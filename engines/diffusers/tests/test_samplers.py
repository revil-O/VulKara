# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
import pytest

import samplers


def test_labels_and_ids():
    assert samplers.normalize("DPM++ 2M") == "dpmpp_2m"
    assert samplers.normalize("dpmpp_2m") == "dpmpp_2m"
    assert samplers.normalize("Default") == "default"
    assert samplers.normalize(None) == "default"
    assert samplers.normalize("Euler (flow)") == "flow_euler"


def test_families():
    assert "dpmpp_2m" in samplers.for_family("sdxl") and "flow_euler" not in samplers.for_family("sdxl")
    assert "flow_heun" in samplers.for_family("sd3") and "ddim" not in samplers.for_family("sd3")
    assert "flow_heun" not in samplers.for_family("flux1")
    assert samplers.for_family("unknown") == []


def test_labels_match_the_form():
    """src/shared/samplers.ts lists the same labels."""
    import os
    js = open(os.path.join(os.path.dirname(__file__), "..", "..", "..", "src", "shared", "samplers.ts")).read()
    for label, _, _, _ in samplers.SAMPLERS.values():
        assert "'%s'" % label in js, label


def test_a_sampler_without_sigma_switch_runs_with_its_own(capsys):
    """GitHub issue #7: Euler a + Karras stopped the job; now the sampler's own schedule is used and a line logged."""
    pytest.importorskip("diffusers")
    s = samplers.make("Euler a", "Karras", {"_class_name": "EulerDiscreteScheduler", "num_train_timesteps": 1000}, "sdxl")
    assert type(s).__name__ == "EulerAncestralDiscreteScheduler"
    assert "does not work with EulerAncestralDiscreteScheduler" in capsys.readouterr().err


def test_the_form_knows_which_samplers_take_no_sigma_schedule():
    """src/shared/samplers.ts NO_SIGMAS lists the samplers whose diffusers scheduler has no sigma switch: checked
    against the installed diffusers, so an update that adds or drops one shows here."""
    pytest.importorskip("diffusers")
    import inspect
    import os
    import re
    import diffusers
    js = open(os.path.join(os.path.dirname(__file__), "..", "..", "..", "src", "shared", "samplers.ts")).read()
    listed = set(re.findall(r"'([^']+)'", re.search(r"const NO_SIGMAS = \[([^\]]*)\]", js).group(1)))
    actual = {label for label, _, cls, _ in samplers.SAMPLERS.values()
              if "use_karras_sigmas" not in inspect.signature(getattr(diffusers, cls).__init__).parameters}
    assert listed == actual


def test_an_unknown_sigma_schedule_is_refused():
    pytest.importorskip("diffusers")
    with pytest.raises(ValueError, match="Unknown sigma schedule"):
        samplers.make("Euler", "karass", {"_class_name": "EulerDiscreteScheduler", "num_train_timesteps": 1000}, "sdxl")


def test_default_needs_no_scheduler():
    assert samplers.make("Default", "Default", {"_class_name": "EulerDiscreteScheduler"}, "sdxl") is None


def test_wrong_family_is_refused():
    with pytest.raises(ValueError, match="does not work"):
        samplers.make("DDIM", "Default", {"_class_name": "FlowMatchEulerDiscreteScheduler"}, "flux1")


def test_karras_on_sdxl():
    pytest.importorskip("diffusers")
    s = samplers.make("DPM++ 2M", "Karras", {"_class_name": "EulerDiscreteScheduler", "num_train_timesteps": 1000}, "sdxl")
    assert type(s).__name__ == "DPMSolverMultistepScheduler" and s.config.use_karras_sigmas


def test_a_model_with_pndm_runs_dpm_2m_karras_by_default():
    """PNDM (SD 1.x/2.x base configurations) breaks faces of fine-tunes: their default becomes DPM++ 2M Karras."""
    diffusers = pytest.importorskip("diffusers")
    pndm = diffusers.PNDMScheduler(beta_start=0.00085, beta_end=0.012, beta_schedule="scaled_linear", skip_prk_steps=True)
    s = samplers.own_default(pndm, "sd1")
    assert type(s).__name__ == "DPMSolverMultistepScheduler" and s.config.use_karras_sigmas
    assert s.config.beta_end == 0.012
    euler = diffusers.EulerDiscreteScheduler()
    assert samplers.own_default(euler, "sdxl") is euler
    assert samplers.own_default(pndm, "unknown") is pndm


def _dpm_cfg():
    import diffusers
    # a config as read from a model's scheduler_config.json: no private keys
    cfg = {k: v for k, v in diffusers.DPMSolverMultistepScheduler().config.items() if not k.startswith("_")}
    cfg["use_karras_sigmas"] = True
    return diffusers.DPMSolverMultistepScheduler, cfg


@pytest.mark.parametrize("chosen", ["exponential", "beta"])
def test_chosen_sigmas_override_model_config(chosen):
    cls, cfg = _dpm_cfg()
    s = samplers._build(cls, cfg, {}, chosen)
    for name, key in samplers.SIGMAS.items():
        assert s.config[key] is (name == chosen), key


def test_default_keeps_model_sigmas():
    cls, cfg = _dpm_cfg()
    assert samplers._build(cls, cfg, {}, "default").config["use_karras_sigmas"] is True


def _sde_step(seed):
    import torch
    s = samplers.make("DPM++ SDE", "Karras", {"_class_name": "EulerDiscreteScheduler", "num_train_timesteps": 1000}, "sdxl")
    samplers.seed_noise(s, seed)  # as the engine does: before the pipeline sets the time steps
    s.set_timesteps(4)
    x = torch.ones(1, 4, 8, 8)
    return s.step(torch.zeros_like(x), s.timesteps[0], x).prev_sample


def test_dpm_sde_noise_follows_the_seed():
    """DPM++ SDE draws its noise from its own Brownian tree: without the picture's seed it was random (another
    picture every run, RealVisXL's default)."""
    pytest.importorskip("torchsde")
    import torch
    assert torch.equal(_sde_step(7), _sde_step(7))
    assert not torch.equal(_sde_step(7), _sde_step(8))
