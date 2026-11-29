// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// Develops RAW and HEIC photos with Core Image (CIRAWFilter for camera RAW, plain filters for everything else), on
// this Mac, GPU, nothing to download. Runs as a lasting process while the Develop page is open, so the photo opened
// last stays decoded for quick previews until another path or `forget` comes.
//
// Protocol: one JSON object per line on stdin, one answer per line on stdout with the same id.
//   {id, cmd:'info', path}      -> {id, ok, raw, supported, reason?, camera?, lens?, width, height, defaults, can}
//   {id, cmd:'preview', path, settings, maxSide, out}  -> {id, ok, out, ms}  (JPEG, longest side <= maxSide)
//   {id, cmd:'auto', path}      -> {id, ok, settings}  (from CIImage.autoAdjustmentFilters)
//   {id, cmd:'render', path, settings, out, format:'jpeg'|'tiff16'} -> {id, ok, out}
//   {id, cmd:'forget'}          -> {id, ok}  (lets the held photo go)
// Errors: {id, ok:false, error} in English (the app shows its own text). Files are written to <out>.part first and
// renamed when complete, so a half-written file never carries the real name. Nothing is written over the source
// photo; render never overwrites an existing file (preview may replace its own earlier preview). Settings are
// src/shared/develop.ts's DevelopSettings; an optional field left out means the photo's (camera's) own default.

import CoreImage
import Foundation
import ImageIO
import UniformTypeIdentifiers

struct Fail: Error { let message: String; init(_ m: String) { message = m } }

// One context for the whole run: Metal on the default GPU; its caches make repeated previews of one photo fast.
let context = CIContext()
let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!
let displayP3 = CGColorSpace(name: CGColorSpace.displayP3)!

/// The photo opened last. RAW keeps its CIRAWFilter (decoding state lives there), anything else its CIImage.
final class Photo {
  let path: String
  let raw: CIRAWFilter?
  let image: CIImage?
  let properties: [CFString: Any]
  // the RAW filter's own values as opened: our sliders are offsets from these, and each call starts from them again
  var base: [String: Any] = [:]

  init(path: String, raw: CIRAWFilter?, image: CIImage?, properties: [CFString: Any]) {
    self.path = path; self.raw = raw; self.image = image; self.properties = properties
    if let f = raw {
      base = ["exposure": f.exposure, "temperature": f.neutralTemperature, "tint": f.neutralTint,
              "contrast": f.contrastAmount, "boostShadow": f.boostShadowAmount,
              "noiseLuminance": f.luminanceNoiseReductionAmount, "noiseColor": f.colorNoiseReductionAmount,
              "sharpness": f.sharpnessAmount, "detail": f.detailAmount, "moire": f.moireReductionAmount,
              "lensCorrection": f.isLensCorrectionEnabled]
      if #available(macOS 26, *) { base["highlightRecovery"] = f.isHighlightRecoveryEnabled }
    }
  }
}

var held: Photo?

/// Camera name as people say it: "NIKON Z 6", not "NIKON CORPORATION NIKON Z 6".
func cameraName(_ props: [CFString: Any]) -> String? {
  let tiff = props[kCGImagePropertyTIFFDictionary] as? [CFString: Any]
  let make = (tiff?[kCGImagePropertyTIFFMake] as? String)?.trimmingCharacters(in: .whitespaces) ?? ""
  let model = (tiff?[kCGImagePropertyTIFFModel] as? String)?.trimmingCharacters(in: .whitespaces) ?? ""
  if model.isEmpty { return make.isEmpty ? nil : make }
  let brand = make.split(separator: " ").first.map(String.init) ?? ""
  return brand.isEmpty || model.lowercased().hasPrefix(brand.lowercased()) ? model : "\(brand) \(model)"
}

func lensName(_ props: [CFString: Any]) -> String? {
  let exif = props[kCGImagePropertyExifDictionary] as? [CFString: Any]
  let aux = props[kCGImagePropertyExifAuxDictionary] as? [CFString: Any]
  return (exif?[kCGImagePropertyExifLensModel] as? String) ?? (aux?[kCGImagePropertyExifAuxLensModel] as? String)
}

/// Whether this macOS lists the camera, checked before anything is decoded. supportedCameraModels spells names its
/// own way ("Nikon Z6", "Nikon Z 6 2", "Sony Alpha ILCE-7M3") while EXIF says "NIKON CORPORATION" + "NIKON Z 6" or
/// "NIKON Z 6_2", so both are compared as letters and digits only, the list entry ending in the model and starting
/// with the brand. DNG is a documented standard Core Image reads from any camera, so it needs no entry.
func cameraListed(_ props: [CFString: Any], type: UTType) -> Bool {
  if let dng = UTType("com.adobe.raw-image"), type.conforms(to: dng) { return true }
  let squash = { (t: String) in t.lowercased().filter { $0.isLetter || $0.isNumber } }
  let tiff = props[kCGImagePropertyTIFFDictionary] as? [CFString: Any]
  let brand = squash(((tiff?[kCGImagePropertyTIFFMake] as? String) ?? "").split(separator: " ").first.map(String.init) ?? "")
  let model = squash((tiff?[kCGImagePropertyTIFFModel] as? String) ?? "")
  guard !model.isEmpty else { return false }
  return CIRAWFilter.supportedCameraModels.contains { m in
    let n = squash(m)
    return n.hasPrefix(brand) && n.hasSuffix(model)
  }
}

/// Opens a photo or answers with why not (`unsupported`). Keeps it until another path or `forget`.
enum Opened { case photo(Photo), unsupported(raw: Bool, reason: String) }

func open(_ path: String) throws -> Opened {
  if let p = held, p.path == path { return .photo(p) }
  held = nil
  var isDir: ObjCBool = false
  guard FileManager.default.fileExists(atPath: path, isDirectory: &isDir), !isDir.boolValue else { throw Fail("File not found: \(path)") }
  let url = URL(fileURLWithPath: path)
  guard let source = CGImageSourceCreateWithURL(url as CFURL, nil), CGImageSourceGetCount(source) > 0,
        let typeId = CGImageSourceGetType(source) as String?, let type = UTType(typeId) else {
    return .unsupported(raw: false, reason: "Not a photo this Mac can read")
  }
  let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] ?? [:]
  if type.conforms(to: .rawImage) {
    // A camera missing from the list may still be one whose name is spelled differently there: then the decoder
    // has the last word (it answers nil for cameras it does not know).
    let listed = cameraListed(props, type: type)
    guard let f = CIRAWFilter(imageURL: url), f.outputImage != nil else {
      return .unsupported(raw: true, reason: listed ? "Core Image could not decode this RAW photo"
        : "This macOS does not support the camera \(cameraName(props) ?? "of this photo")")
    }
    if !listed { FileHandle.standardError.write(Data("camera \(cameraName(props) ?? "?") not in supportedCameraModels, decoded anyway\n".utf8)) }
    let p = Photo(path: path, raw: f, image: nil, properties: props)
    held = p
    return .photo(p)
  }
  guard type.conforms(to: .image), let image = CIImage(contentsOf: url, options: [.applyOrientationProperty: true]) else {
    return .unsupported(raw: false, reason: "Not a photo this Mac can read")
  }
  let p = Photo(path: path, raw: nil, image: image, properties: props)
  held = p
  return .photo(p)
}

// JSON numbers come as NSNumber; anything else means "not given"
func num(_ s: [String: Any], _ k: String) -> Double? { (s[k] as? NSNumber).map { $0.doubleValue } }
func flag(_ s: [String: Any], _ k: String) -> Bool? { (s[k] as? NSNumber).map { $0.boolValue } }
func f4(_ v: Float) -> Double { (Double(v) * 10000).rounded() / 10000 }

// Our 0...1 detail against CIRAWFilter's 0...3.
let detailScale: Float = 3

func info(_ path: String) throws -> [String: Any] {
  let can0: [String: Bool] = ["noise": false, "sharpness": false, "detail": false, "moire": false,
                              "lensCorrection": false, "highlightRecovery": false, "localToneMap": false]
  let plain: [String: Any] = ["format": 1, "exposure": 0, "contrast": 0, "highlights": 0, "shadows": 0,
                              "vibrance": 0, "saturation": 0, "rotate": 0, "straighten": 0]
  switch try open(path) {
  case .unsupported(let raw, let reason):
    return ["raw": raw, "supported": false, "reason": reason, "width": 0, "height": 0, "defaults": plain, "can": can0]
  case .photo(let p):
    var out: [String: Any] = ["raw": p.raw != nil, "supported": true]
    if let c = cameraName(p.properties) { out["camera"] = c }
    if let l = lensName(p.properties) { out["lens"] = l }
    var d = plain
    var can = can0
    let extent: CGRect
    if let f = p.raw {
      f.scaleFactor = 1
      extent = f.outputImage?.extent ?? .zero  // upright: CIRAWFilter applies the file's orientation
      d["temperature"] = f4(f.neutralTemperature)
      d["tint"] = f4(f.neutralTint)
      can["noise"] = f.isLuminanceNoiseReductionSupported || f.isColorNoiseReductionSupported
      if f.isLuminanceNoiseReductionSupported { d["noiseLuminance"] = f4(f.luminanceNoiseReductionAmount) }
      if f.isColorNoiseReductionSupported { d["noiseColor"] = f4(f.colorNoiseReductionAmount) }
      can["sharpness"] = f.isSharpnessSupported
      if f.isSharpnessSupported { d["sharpness"] = f4(f.sharpnessAmount) }
      can["detail"] = f.isDetailSupported
      if f.isDetailSupported { d["detail"] = f4(min(1, f.detailAmount / detailScale)) }
      can["moire"] = f.isMoireReductionSupported
      if f.isMoireReductionSupported { d["moire"] = f4(f.moireReductionAmount) }
      can["lensCorrection"] = f.isLensCorrectionSupported
      if f.isLensCorrectionSupported { d["lensCorrection"] = f.isLensCorrectionEnabled }
      can["localToneMap"] = f.isLocalToneMapSupported
      if #available(macOS 26, *), f.isHighlightRecoverySupported {
        can["highlightRecovery"] = true
        d["highlightRecovery"] = f.isHighlightRecoveryEnabled
      }
    } else {
      extent = p.image!.extent
      // the general filters: noise reduction and sharpening work on any picture, the RAW-only ones do not exist
      can["noise"] = true; can["sharpness"] = true
      d["temperature"] = 6500; d["tint"] = 0
      d["noiseLuminance"] = 0; d["sharpness"] = 0
    }
    out["width"] = Int(extent.width.rounded()); out["height"] = Int(extent.height.rounded())
    out["defaults"] = d
    out["can"] = can
    return out
  }
}

/// The photo with the settings applied, upright, rotated, straightened and cropped. `scale` < 1 asks for a smaller
/// picture (previews): RAW decodes at that size (scaleFactor, draft mode), other photos are scaled down first.
func developed(_ p: Photo, _ s: [String: Any], scale: CGFloat, draft: Bool) throws -> CIImage {
  var img: CIImage
  if let f = p.raw {
    let b = p.base
    f.scaleFactor = Float(scale)
    f.isDraftModeEnabled = draft
    // exposure in EV on top of the camera's own
    f.exposure = (b["exposure"] as! Float) + Float(num(s, "exposure") ?? 0)
    f.neutralTemperature = num(s, "temperature").map(Float.init) ?? (b["temperature"] as! Float)
    f.neutralTint = num(s, "tint").map(Float.init) ?? (b["tint"] as! Float)
    // contrast -1...1 around the camera's amount: -1 = 0, 0 = camera, +1 = 1 (CIRAWFilter's range is 0...1)
    let c0 = b["contrast"] as! Float, c = Float(num(s, "contrast") ?? 0)
    if f.isContrastSupported { f.contrastAmount = c0 + c * (c > 0 ? 1 - c0 : c0) }
    // shadows -1...1 onto boostShadowAmount 0...2 (1 = as decoded): RAW data still holds the dark detail
    f.boostShadowAmount = (b["boostShadow"] as! Float) + Float(num(s, "shadows") ?? 0)
    if f.isLuminanceNoiseReductionSupported { f.luminanceNoiseReductionAmount = num(s, "noiseLuminance").map(Float.init) ?? (b["noiseLuminance"] as! Float) }
    if f.isColorNoiseReductionSupported { f.colorNoiseReductionAmount = num(s, "noiseColor").map(Float.init) ?? (b["noiseColor"] as! Float) }
    if f.isSharpnessSupported { f.sharpnessAmount = num(s, "sharpness").map(Float.init) ?? (b["sharpness"] as! Float) }
    if f.isDetailSupported { f.detailAmount = num(s, "detail").map { Float($0) * detailScale } ?? (b["detail"] as! Float) }
    if f.isMoireReductionSupported { f.moireReductionAmount = num(s, "moire").map(Float.init) ?? (b["moire"] as! Float) }
    if f.isLensCorrectionSupported { f.isLensCorrectionEnabled = flag(s, "lensCorrection") ?? (b["lensCorrection"] as! Bool) }
    if #available(macOS 26, *), f.isHighlightRecoverySupported {
      f.isHighlightRecoveryEnabled = flag(s, "highlightRecovery") ?? (b["highlightRecovery"] as! Bool)
    }
    guard let o = f.outputImage else { throw Fail("Core Image could not decode this RAW photo") }
    img = o
    // a camera without a contrast control still gets the slider, through the general filter below
    if !f.isContrastSupported && c != 0 { img = img.applyingFilter("CIColorControls", parameters: ["inputContrast": 1 + 0.5 * c]) }
  } else {
    img = p.image!
    if scale < 1 { img = img.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: scale, kCIInputAspectRatioKey: 1]) }
    if let ev = num(s, "exposure"), ev != 0 { img = img.applyingFilter("CIExposureAdjust", parameters: [kCIInputEVKey: ev]) }
    // white balance as in RAW converters: the light the photo was taken in; higher = the picture gets warmer.
    // A JPEG/HEIC is already balanced, so 6500 K / 0 is "as it is".
    let t = num(s, "temperature") ?? 6500, tint = num(s, "tint") ?? 0
    if t != 6500 || tint != 0 {
      img = img.applyingFilter("CITemperatureAndTint", parameters: ["inputNeutral": CIVector(x: t, y: tint), "inputTargetNeutral": CIVector(x: 6500, y: 0)])
    }
    // shadows -1...1 = CIHighlightShadowAdjust's shadowAmount (0 = unchanged)
    if let sh = num(s, "shadows"), sh != 0 { img = img.applyingFilter("CIHighlightShadowAdjust", parameters: ["inputShadowAmount": sh]) }
    // contrast -1...1 onto CIColorControls 0.5...1.5 (1 = unchanged); wider makes banding in 8-bit pictures
    if let c = num(s, "contrast"), c != 0 { img = img.applyingFilter("CIColorControls", parameters: ["inputContrast": 1 + 0.5 * c]) }
    if let n = num(s, "noiseLuminance"), n > 0 {
      // 0...1 onto noise level 0...0.1 (CINoiseReduction's useful range), sharpness kept at its default
      img = img.applyingFilter("CINoiseReduction", parameters: ["inputNoiseLevel": n * 0.1, "inputSharpness": 0.4])
    }
    if let sh = num(s, "sharpness"), sh > 0 { img = img.applyingFilter("CISharpenLuminance", parameters: ["inputSharpness": sh * 2]) }
  }
  // highlights -1...1 onto CIHighlightShadowAdjust's highlightAmount 0...2 (1 = unchanged; < 1 pulls bright parts
  // down). Above 1 lies outside the filter's documented 0...1 and brightens only mildly.
  if let h = num(s, "highlights"), h != 0 { img = img.applyingFilter("CIHighlightShadowAdjust", parameters: ["inputHighlightAmount": 1 + h]) }
  if let v = num(s, "vibrance"), v != 0 { img = img.applyingFilter("CIVibrance", parameters: ["inputAmount": v]) }
  if let sa = num(s, "saturation"), sa != 0 { img = img.applyingFilter("CIColorControls", parameters: [kCIInputSaturationKey: 1 + sa]) }
  return geometry(img, s)
}

/// Turn by quarters (clockwise), straighten (degrees, clockwise) without empty corners, then crop on that upright
/// picture (x, y, w, h as parts of its width and height, y from the top as the page draws it).
func geometry(_ input: CIImage, _ s: [String: Any]) -> CIImage {
  var img = input
  let quarter = Int(num(s, "rotate") ?? 0)
  // oriented() turns by whole pixels; a rotation matrix leaves fractional extents (a 1-px edge)
  if let o: CGImagePropertyOrientation = [90: .right, 180: .down, 270: .left][quarter] { img = img.oriented(o) }
  let deg = num(s, "straighten") ?? 0
  if deg != 0 {
    let e = img.extent
    let a = abs(CGFloat(deg) * .pi / 180), w = e.width, h = e.height
    // the largest rectangle of the same shape that stays inside the turned picture
    let k = min(w / (w * cos(a) + h * sin(a)), h / (w * sin(a) + h * cos(a)))
    let mid = CGPoint(x: e.midX, y: e.midY)
    img = img.transformed(by: CGAffineTransform(translationX: -mid.x, y: -mid.y)
      .concatenating(CGAffineTransform(rotationAngle: -CGFloat(deg) * .pi / 180))
      .concatenating(CGAffineTransform(translationX: mid.x, y: mid.y)))
    img = img.cropped(to: CGRect(x: mid.x - w * k / 2, y: mid.y - h * k / 2, width: w * k, height: h * k))
  }
  if let c = s["crop"] as? [String: Any], let x = num(c, "x"), let y = num(c, "y"), let w = num(c, "w"), let h = num(c, "h"),
     w > 0, h > 0 {
    let e = img.extent
    img = img.cropped(to: CGRect(x: e.minX + CGFloat(x) * e.width, y: e.maxY - CGFloat(y + h) * e.height,
                                 width: CGFloat(w) * e.width, height: CGFloat(h) * e.height).integral)
  }
  // writers want the picture at 0,0
  return img.transformed(by: CGAffineTransform(translationX: -img.extent.minX, y: -img.extent.minY))
}

/// Metadata for a written photo: every group the camera wrote (EXIF, TIFF, GPS, IPTC, maker notes …) unchanged, but
/// orientation reset to up, because the pixels are already turned; sizes left out, they no longer match after a crop.
/// The picture's own top-level values (pixel size, depth, colour model) come from the written picture.
func metadata(_ p: Photo) -> [String: Any] {
  var out: [String: Any] = [:]
  for (k, v) in p.properties where v is [AnyHashable: Any] { out[k as String] = v }
  if var exif = out[kCGImagePropertyExifDictionary as String] as? [CFString: Any] {
    exif[kCGImagePropertyExifPixelXDimension] = nil; exif[kCGImagePropertyExifPixelYDimension] = nil
    out[kCGImagePropertyExifDictionary as String] = exif
  }
  if var tiff = out[kCGImagePropertyTIFFDictionary as String] as? [CFString: Any] {
    tiff[kCGImagePropertyTIFFOrientation] = 1
    out[kCGImagePropertyTIFFDictionary as String] = tiff
  }
  out[kCGImagePropertyOrientation as String] = 1
  return out
}

/// Same file? By path (symlinks resolved) and, when both exist, by disk and file number (hard links).
func sameFile(_ a: String, _ b: String) -> Bool {
  let real = { (p: String) in URL(fileURLWithPath: p).standardizedFileURL.resolvingSymlinksInPath().path }
  if real(a) == real(b) { return true }
  let id = { (p: String) -> [AnyHashable]? in
    guard let at = try? FileManager.default.attributesOfItem(atPath: p),
          let dev = at[.systemNumber] as? NSNumber, let ino = at[.systemFileNumber] as? NSNumber else { return nil }
    return [dev, ino]
  }
  guard let x = id(a), let y = id(b) else { return false }
  return x == y
}

/// Writes <out>.part (never over an existing file), then moves it to <out>. The photo itself is never written to.
/// `replace`: previews are the helper's own scratch files and may be replaced; exports never overwrite anything.
func write(_ data: Data?, to out: String, source: String, replace: Bool) throws {
  guard !sameFile(out, source) else { throw Fail("Refusing to write over the original photo: \(out)") }
  guard let data else { throw Fail("Core Image could not encode the picture") }
  let fm = FileManager.default
  if !replace && fm.fileExists(atPath: out) { throw Fail("File already exists: \(out)") }
  let part = out + ".part"
  do {
    try data.write(to: URL(fileURLWithPath: part), options: .withoutOverwriting)
  } catch {
    throw Fail("Could not write \(part): \(error.localizedDescription)")  // an existing .part is not ours to delete
  }
  do {
    if replace && fm.fileExists(atPath: out) {
      _ = try fm.replaceItemAt(URL(fileURLWithPath: out), withItemAt: URL(fileURLWithPath: part))
    } else {
      try fm.moveItem(atPath: part, toPath: out)  // fails if out appeared meanwhile
    }
  } catch {
    try? fm.removeItem(atPath: part)
    throw Fail("Could not write \(out): \(error.localizedDescription)")
  }
}

func photo(_ path: String) throws -> Photo {
  switch try open(path) {
  case .photo(let p): return p
  case .unsupported(_, let reason): throw Fail(reason)
  }
}

func preview(_ path: String, _ s: [String: Any], maxSide: Double, out: String) throws -> [String: Any] {
  let t0 = Date()
  let p = try photo(path)
  let full = p.raw.map { $0.nativeSize } ?? p.image!.extent.size
  // a crop keeps only part of the picture: decode that much larger, so the crop still fills maxSide
  let c = s["crop"] as? [String: Any]
  let part = CGFloat(max(c.flatMap { num($0, "w") } ?? 1, c.flatMap { num($0, "h") } ?? 1))
  let scale = min(1, CGFloat(maxSide) / (max(full.width, full.height, 1) * min(1, max(part, 0.01))))
  var img = try developed(p, s, scale: scale, draft: true)
  // the RAW decoder rounds its scaled size; never hand back more than asked
  let longest = max(img.extent.width, img.extent.height)
  if longest > CGFloat(maxSide) {
    img = img.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: CGFloat(maxSide) / longest, kCIInputAspectRatioKey: 1])
    img = img.cropped(to: CGRect(x: 0, y: 0, width: floor(img.extent.width), height: floor(img.extent.height)))
  }
  img = img.settingProperties([:])
  try write(context.jpegRepresentation(of: img, colorSpace: sRGB, options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.85]), to: out, source: path, replace: true)
  return ["out": out, "ms": Int(Date().timeIntervalSince(t0) * 1000)]
}

func render(_ path: String, _ s: [String: Any], out: String, format: String) throws -> [String: Any] {
  // a full-size render fills the context's caches with gigabytes no preview needs again
  defer { context.clearCaches() }
  let p = try photo(path)
  let img = try developed(p, s, scale: 1, draft: false).settingProperties(metadata(p))
  switch format {
  case "jpeg":
    try write(context.jpegRepresentation(of: img, colorSpace: sRGB, options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.92]), to: out, source: path, replace: false)
  case "tiff16":
    try write(context.tiffRepresentation(of: img, format: .RGBA16, colorSpace: displayP3, options: [:]), to: out, source: path, replace: false)
  default:
    throw Fail("Unknown format: \(format)")
  }
  return ["out": out]
}

/// Suggested slider values from Core Image's auto enhance, read back from the filters it picks. Taken from a small
/// rendition at the camera's defaults (auto looks at the whole picture, size barely matters). Mapped:
/// CIVibrance amount -> vibrance; CIHighlightShadowAdjust shadowAmount -> shadows, highlightAmount - 1 -> highlights;
/// CIToneCurve: the middle point's lift -> exposure (log2 of y/x), the slope between first and last point -> contrast.
/// CIFaceBalance (skin tone) has no slider of ours and is left out; red eye and crop are not asked for.
func auto(_ path: String) throws -> [String: Any] {
  let p = try photo(path)
  let full = p.raw.map { $0.nativeSize } ?? p.image!.extent.size
  let small = try developed(p, [:], scale: min(1, 1024 / max(full.width, full.height, 1)), draft: true)
  var out: [String: Any] = [:]
  let clamp = { (v: Double, lo: Double, hi: Double) in (min(hi, max(lo, v)) * 10000).rounded() / 10000 }
  for f in small.autoAdjustmentFilters(options: [.crop: false, .redEye: false]) {
    switch f.name {
    case "CIVibrance":
      if let a = f.value(forKey: "inputAmount") as? NSNumber { out["vibrance"] = clamp(a.doubleValue, -1, 1) }
    case "CIHighlightShadowAdjust":
      if let a = f.value(forKey: "inputShadowAmount") as? NSNumber { out["shadows"] = clamp(a.doubleValue, -1, 1) }
      if let a = f.value(forKey: "inputHighlightAmount") as? NSNumber { out["highlights"] = clamp(a.doubleValue - 1, -1, 1) }
    case "CIToneCurve":
      let pt = { (k: String) in (f.value(forKey: k) as? CIVector).map { (Double($0.x), Double($0.y)) } }
      if let m = pt("inputPoint2"), m.0 > 0, m.1 > 0 { out["exposure"] = clamp(log2(m.1 / m.0), -5, 5) }
      if let a = pt("inputPoint0"), let b = pt("inputPoint4"), b.0 > a.0 { out["contrast"] = clamp((b.1 - a.1) / (b.0 - a.0) - 1, -1, 1) }
    default: break
    }
  }
  return ["settings": out]
}

func reply(_ obj: [String: Any]) {
  let data = (try? JSONSerialization.data(withJSONObject: obj)) ?? Data(#"{"ok":false,"error":"reply not encodable"}"#.utf8)
  FileHandle.standardOutput.write(data + Data("\n".utf8))
}

while let line = readLine() {
  guard let msg = (try? JSONSerialization.jsonObject(with: Data(line.utf8))) as? [String: Any] else {
    reply(["id": NSNull(), "ok": false, "error": "Not a JSON object line"])
    continue
  }
  let id = msg["id"] ?? NSNull()
  let path = msg["path"] as? String ?? ""
  let settings = msg["settings"] as? [String: Any] ?? [:]
  do {
    var r: [String: Any]
    switch msg["cmd"] as? String {
    case "info": r = try info(path)
    case "preview":
      guard let o = msg["out"] as? String, let m = num(msg, "maxSide"), m >= 16 else { throw Fail("preview needs out and maxSide") }
      r = try preview(path, settings, maxSide: m, out: o)
    case "auto": r = try auto(path)
    case "render":
      guard let o = msg["out"] as? String else { throw Fail("render needs out") }
      r = try render(path, settings, out: o, format: msg["format"] as? String ?? "jpeg")
    case "forget": held = nil; context.clearCaches(); r = [:]
    default: throw Fail("Unknown command: \(msg["cmd"] ?? "none")")
    }
    r["id"] = id; r["ok"] = true
    reply(r)
  } catch let e as Fail {
    reply(["id": id, "ok": false, "error": e.message])
  } catch {
    reply(["id": id, "ok": false, "error": error.localizedDescription])
  }
}
