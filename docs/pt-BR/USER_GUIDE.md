# Guia do usuário do VulKara

[English](../USER_GUIDE.md) · [Deutsch](../de/USER_GUIDE.md) · [Español](../es/USER_GUIDE.md) · **Português (Brasil)** · [Português (Portugal)](../pt-PT/USER_GUIDE.md)

O VulKara, *seu gerador local de imagens com IA, com alta privacidade*, cria imagens e vídeos curtos e restaura fotos
antigas num Mac com Apple silicon. Tudo é calculado no próprio Mac; a rede só é usada para baixar runtimes, modelos e
as descrições de LoRAs, e para procurar atualizações. Este guia descreve cada página do app, o que cada ajuste faz e onde o app guarda seus dados.

![VulKara](../images/banner.jpg)

## Sumário

1. [Primeiros passos](#1-primeiros-passos)
2. [A janela](#2-a-janela)
3. [Texto para imagem](#3-texto-para-imagem)
4. [Estilos](#4-estilos)
5. [Imagem para imagem](#5-imagem-para-imagem)
6. [Inpainting](#6-inpainting)
7. [Tela de IA](#7-tela-de-ia)
8. [Vídeo](#8-vídeo)
9. [Ampliar](#9-ampliar), [Melhorar: ferramentas de foto](#melhorar-ferramentas-de-foto)
10. [Restaurar](#10-restaurar), [Digitalizações: fotos de um scanner de mesa](#digitalizações-fotos-de-um-scanner-de-mesa), [Revelar: fotos RAW e HEIC](#revelar-fotos-raw-e-heic)
11. [Editor de pose](#11-editor-de-pose)
12. [Ilusão](#12-ilusão)
13. [LoRAs](#13-loras)
14. [Treinamento](#14-treinamento)
15. [Modelos](#15-modelos)
16. [Histórico](#16-histórico)
17. [Dicas e truques](#17-dicas-e-truques)
18. [A visualização grande](#18-a-visualização-grande)
19. [Ajustes](#19-ajustes)
20. [Hardware, Registros, Novidades, Licenças, Sobre](#20-hardware-registros-novidades-licenças-sobre), [Relatar um problema](#relatar-um-problema)
21. [Regras de conteúdo](#21-regras-de-conteúdo)
22. [Onde ficam os dados](#22-onde-ficam-os-dados)
23. [Solução de problemas](#23-solução-de-problemas)

---

## 1. Primeiros passos

### Instalação

O VulKara vem como DMG. Abra-o e arraste o VulKara para *Aplicativos*. O app e o DMG são assinados com um Developer ID
e notarizados pela Apple, então o macOS pergunta só uma vez se deve abrir um app baixado da internet. Uma versão
assinada, mas não notarizada, é bloqueada pelo Gatekeeper na primeira abertura em outro Mac: abra **Ajustes do Sistema →
Privacidade e Segurança**, role até a mensagem sobre o VulKara e clique em **Abrir Mesmo Assim** (ou clique com a tecla
Control pressionada no app no Finder e escolha **Abrir**). Isso só é necessário uma vez.

Com o [Homebrew](https://brew.sh) também dá para instalar o VulKara pelo Terminal: `brew install --cask revil-O/tap/vulkara`. As versões novas vêm
depois com `brew upgrade --cask vulkara`.

### A tela de abertura

Ao iniciar, aparece uma janela com a imagem da forja: o martelo rúnico golpeia a bigorna, as faíscas viram pixels
incandescentes e deles é forjada a valquíria. O nome une os dois: Vulcano, o deus romano da forja, e Kára, uma
valquíria da lenda nórdica. Abaixo do nome ficam o slogan, a versão e o copyright; a imagem leva o ícone da UE
*AI GENERATED* no canto inferior direito. Enquanto isso, o app carrega por trás da imagem (*Preparando …*); assim que
ele está pronto e a tela de abertura já foi exibida por cinco segundos, ela se fecha sozinha e o app abre. Um clique
(ou ↩ ou Espaço) a fecha antes, assim que o app estiver pronto. A tela de abertura é uma pequena janela própria: mesmo
com *Preferir abas: Sempre* nos ajustes do macOS, ela não abre como aba da janela principal.

### A página Início

![Página Início](../screenshots/pt-BR/start.jpg)

A página Início mostra três passos. Cada passo recebe uma marca de verificação quando é concluído:

1. **Instalar um runtime** (Ajustes → Runtimes). Um runtime é o software que executa os modelos. Comece com
   **Diffusers (Apple GPU)**: ele executa a maioria dos modelos e também o importador, a detecção de pose e o filtro de
   conteúdo. O **MLX** é mais rápido para modelos FLUX e Z-Image e é o único runtime para Krea 2, Ideogram 4 e FLUX 3 Image Klein. O **ComfyUI** é opcional
   e necessário para vídeo, ampliação e modelos Anima, Lumina 2, Pony V7, MOSS-Image, Ming-Image e Fibo 2.0.
2. **Obter um modelo** (Modelos → Recomendados). Para uma primeira tentativa, use *SDXL 1.0* ou *DreamShaper XL v2 Turbo*
   num Mac com 16 GB de memória, ou *Stable Diffusion 1.5* num com 8 GB.
3. **Criar sua primeira imagem** (Texto). Descreva a imagem e pressione **Gerar** ou ⌘↩. O passo é marcado quando a
   primeira imagem fica pronta (ou quando o histórico já tem uma) e continua marcado mesmo depois de o histórico ser
   esvaziado.

Abaixo dos passos, a página conta os runtimes, modelos e LoRAs instalados.

O menu no canto superior direito escolhe o idioma do app (*Sistema*, English, Deutsch, Español, Português (Brasil),
Português (Portugal)), a mesma
opção de **Ajustes → Aparência → Idioma**.

**Requisitos do sistema:** macOS 14 (Sonoma) ou mais novo em Apple silicon (M1 ou mais novo), pelo menos 8 GB de memória (16 GB ou mais para
SDXL, 32 GB ou mais para os modelos FLUX grandes) e espaço livre no SSD para os runtimes (cerca de 1–1,5 GB cada) e para
os modelos (2–35 GB cada).

**Macs com Intel:** a versão Intel terminou com a 0.11.16. O último `VulKara-0.11.16-x64.dmg` continua na
[página de versões](https://github.com/revil-O/VulKara/releases/tag/v0.11.16), mas não recebe mais atualizações.

## 2. A janela

| Parte | O que faz |
| --- | --- |
| **Barra de navegação** (esquerda) | Agrupa as páginas, cada grupo com um tom próprio: *Início*; *Criar* (imagens novas): Texto, Imagem, Tela, Vídeo, Ilusão; *Editar* (uma imagem que você já tem): Inpainting, Melhorar, Ampliar, Restaurar, Digitalizar, Revelar; *Ferramentas*: Pose, LoRA, Treino; *Biblioteca*: Modelos, Histórico, Favoritos, Dicas. Numa janela baixa demais para eles, a barra fica mais larga e mostra os grupos em duas colunas. Os ícones na parte de baixo abrem Ajustes, Registros, Novidades, Licenças e Sobre. |
| **Área de trabalho** (centro) | A entrada da página (prompt, imagem, tela) e, abaixo dela, os resultados desta página. Um resultado cujo arquivo foi apagado ou movido aparece como *Arquivo ausente*; <img src="../icons/x.svg" width="14" height="14" alt="×"> o remove da lista. |
| **Painel de ajustes** (direita) | Modelo, estilo, tamanho e tudo o mais que molda o resultado. |
| **ⓘ** e **!** | Pequenos selos laranja cujo texto abre quando o ponteiro está sobre eles: **ⓘ** (um anel) é informação simples; **!** (preenchido) avisa que o app faz algo diferente do padrão, por ex. valores que diferem da sugestão do modelo ou um modelo que roda com streaming do SSD. |
| **Barra de tarefas** (embaixo) | A tarefa em andamento: progresso, tempo restante, segundos por passo e **Cancelar**. Quatro chips mostram o que o Mac está fazendo: a memória ocupada pelo VulKara e seus motores, a CPU e a GPU como medidores de nível, e os caches de streaming do SSD com o espaço restante no disco deles (laranja abaixo de 20 GB). Um clique neles abre **Hardware**. **Fila** abre a lista de todas as tarefas. |

As páginas continuam ativas quando você alterna entre elas. Um prompt escrito pela metade continua lá quando você
volta, assim como uma tela ou uma pose. Cada página de geração também lembra seus ajustes depois de reiniciar.

### A fila

- As tarefas rodam **uma de cada vez**, na ordem em que foram adicionadas. Você pode adicionar mais tarefas enquanto
  uma está rodando.
- **Imagens** > 1 adiciona uma tarefa por imagem. As seeds contam a partir da seed escolhida, ou de uma aleatória, então
  cada imagem de uma série pode ser feita de novo.
- No painel da fila, **Cancelar** para a tarefa em andamento e **Remover** tira da lista uma tarefa em espera ou
  concluída. **Limpar concluídas** esvazia a lista de tarefas concluídas.
- Quando a última tarefa em espera termina, o Mac toca um som curto. Você pode desativar isso em Ajustes → Conteúdo →
  *Tocar um som quando a fila terminar*.
- Nenhuma tarefa começa enquanto uma LoRA está em treinamento.
- Fechar a janela não para as tarefas: o VulKara continua rodando com seu ícone na barra de menus (a tarefa em
  andamento, o progresso e quantas aguardam; **Abrir VulKara**, **Monitor**, **Verificar atualização…**, **Ajustes**). **Sair do VulKara** (⌘Q, ou
  no menu do ícone) encerra o app e seus motores; com o acesso remoto ligado, a interface web remota continua
  acessível até lá, e o menu do ícone avisa. **Ajustes…** no menu do app tem ⌘, .

## 3. Texto para imagem

![Texto para imagem](../screenshots/pt-BR/text.jpg)

Descreva a imagem no campo de prompt e pressione **Gerar** (ou ⌘↩). Os resultados aparecem abaixo do prompt como
miniaturas. Uma tarefa em andamento mostra o progresso na sua miniatura, e uma tarefa em espera mostra sua posição na
fila. Clique numa miniatura para abri-la na [visualização grande](#18-a-visualização-grande).

- O **×** no canto de uma miniatura a tira da lista (a imagem continua no histórico); numa tarefa em andamento, ele a
  cancela. Tarefas canceladas e com falha são removidas da mesma forma.
- Uma miniatura de tarefa mostra o essencial. O ponteiro sobre o seu **ⓘ** abre todos os detalhes: o prompt completo,
  tamanho, passos e seed, uma nota sobre como foi feita e o erro completo de uma tarefa que falhou.
- Um **ⓘ** numa imagem abre a nota dela da mesma forma, por exemplo quando foi feita com Diffusers em vez de MLX.
- **Rápido (8 passos)** (FLUX.1 [dev] e seus fine-tunes, abaixo de Passos): a imagem em 8 passos em vez de 20–50, com
  o LoRA Turbo-Alpha da alimama e a guidance 3,5 da sua ficha; passos e guidance são definidos pela opção. Em um Mac
  mini com 16 GB uma imagem de 1024 px levou 4:18 em vez de 11:04 min (28 passos); a composição muda, a qualidade se
  mantém. O LoRA é baixado uma vez nos seus LoRAs com o botão ao lado da opção (694 MB, a licença não comercial do
  FLUX.1 [dev]).
- **Ampliador de prompt** (FLUX 3 Image Klein, Texto para imagem, ao lado de Gerar): o FLUX 3 foi treinado com
  descrições completas de cenas; o ampliador da Black Forest Labs (4 bits, MLX) escreve primeiro uma a partir do seu
  prompt – tema, ambiente, luz, câmera, cores. Um prompt que já é uma descrição completa vai como está, assim como o
  de uma edição com imagem. Ele é baixado uma vez (5,7 GB) com o botão ao lado da opção ou na página Modelos (modelos
  auxiliares); ocupa a memória só para o prompt (cerca de 30 s) e depois é liberado, e a descrição que ele escreveu
  vira a nota da imagem.

  ![Texto para imagem com FLUX 3: a opção Ampliador de prompt ao lado de Gerar](../screenshots/pt-BR/generate_upsampler.jpg)

- **Aprimorador de prompt** (ERNIE-Image, Texto para imagem, ao lado de Gerar): a mesma opção executa com o
  ERNIE-Image o aprimorador da Baidu (Ministral 3 3B, 16 bits, 7,7 GB baixados uma vez), que reescreve um prompt curto
  como uma descrição rica; desligado, o prompt vai como foi escrito. A descrição vira a nota da imagem; num Mac de 16 GB
  o modelo de imagem é descarregado da memória enquanto o aprimorador escreve. Ele escreve em inglês, seja qual for o idioma do prompt; cerca
  de um minuto num M2.

- **Selo de IA da UE** (ao lado de Gerar): coloca, de forma visível, o ícone da Comissão Europeia para conteúdo de IA no
  canto inferior direito de cada imagem. *AI GENERATED* para imagens feitas a partir de um prompt (Texto, Ilusão),
  *AI MODIFIED* quando uma imagem sua é alterada (Imagem, Inpainting), ou o *AI* redondo. **Tom automático** usa o
  ícone preto num canto claro e o branco num canto escuro; *Escuro* e *Claro* o fixam. Tamanhos pequeno, médio e
  grande; **Discreto** é o ícone com 50 % de transparência. Uma prévia mostra o ícone escolhido. Ele é colocado depois
  que o filtro de conteúdo aprova a imagem; de qualquer forma, toda imagem leva a nota no próprio arquivo. Não vale
  para vídeos.
- Uma imagem com selo guarda uma cópia sem o selo (na pasta oculta `.unlabelled` ao lado dela). Quando usada como
  entrada de Imagem, Inpainting, Melhorar, Ampliar ou Restaurar, é essa cópia que é usada, então a nova imagem recebe
  um só selo, sem o antigo aparecendo por baixo. Mover um item do histórico com seus arquivos para a Lixeira move a
  cópia também.

  ![O botão do selo](../screenshots/pt-BR/ai_label.jpg)

  ![Os detalhes de uma tarefa, abertos pelo ponteiro sobre o seu ⓘ](../screenshots/pt-BR/job_details.jpg)

| Ajuste | Faixa | O que faz |
| --- | --- | --- |
| **Modelo** | modelos de imagem instalados | O modelo define a maior parte do visual. Veja [Trocar de modelo](#trocar-de-modelo) para saber o que muda com ele. |
| **Estilo** | 20 estilos em 4 grupos | Envolve o prompt num modelo de estilo, veja [Estilos](#4-estilos). |
| **Tamanho** | 1:1, 4:3, 3:2, 16:9, 3:4, 2:3, 9:16 | Cada miniatura mostra suas proporções. O tamanho é escolhido para corresponder ao número de pixels para o qual o modelo foi treinado. Largura e altura também podem ser escolhidas diretamente. |
| **Passos** | 1–80 | Mais passos dão mais detalhes, até certo ponto. 20–30 serve para a maioria dos modelos; modelos turbo precisam de 4–8, e mais passos só demoram mais. |
| **Guidance** | 0–20, em passos de 0,1 | O quanto a imagem segue o prompt. A régua acima do controle deslizante marca 0, 5, 10, 15 e 20. SDXL funciona melhor com 5–7, SD 1.5 com 7–9, FLUX com 3–4. |
| **Controle** | Nenhum, Pose, Profundidade, Bordas, Line art, Rabisco, Tile | Guia a composição com uma imagem de controle, veja abaixo. Só aparece quando o modelo tem suporte. |
| **Sampler** | depende da família | O método que remove o ruído passo a passo. *Padrão* é o do próprio modelo. A segunda lista define o agendamento de ruído (Karras, Exponential, Beta); ela fica desativada enquanto o sampler é *Padrão*. |
| **Seed** | número ou vazio | A mesma seed com os mesmos ajustes dá a mesma imagem. Vazio significa aleatório; o botão do dado volta para aleatório. |
| **Seeds** (várias imagens) | Em sequência ou Cada uma aleatória | Em sequência: as imagens usam a seed, depois seed + 1, + 2 … Cada uma aleatória: cada imagem recebe sua própria seed aleatória. O histórico guarda a seed de cada imagem, então “Gerar de novo” repete exatamente essa imagem. |
| **Imagens** | 1–20 | Quantas imagens são feitas, cada uma com sua própria seed. |
| **LoRAs** | até 3 | Complementos que ensinam ao modelo um estilo, uma pessoa ou um objeto, cada um com seu próprio peso (−2 a 2; os botões − e + ao lado mudam em décimos, também no celular). Só são oferecidas LoRAs da família do modelo. |
| **Fora da imagem** | texto | O prompt negativo: o que não deve aparecer. Só aparece quando o modelo tem suporte. |

### Refinar rostos (SD 1.5, SDXL)

SD 1.5 e SDXL costumam pintar rostos pequenos borrados ou distorcidos (imagens de corpo inteiro, grupos, ruas). Com
**Refinar rostos**, depois da imagem cada um dos quatro maiores rostos é pintado de novo: a área ao redor em tamanho
total, com o mesmo modelo, prompt e seed a uma **Intensidade** de 40 % (20–60 %), e devolvido com borda suave. Um
rosto que já ocupa grande parte da imagem (um retrato) fica como está; a nota do trabalho diz quantos rostos foram
refinados. O detector de rostos (YuNet, MIT, 0,2 MB) é baixado uma vez; nenhum outro modelo é necessário e a memória
fica como para a própria imagem.

Num Mac mini de 16 GB cada rosto levou cerca de 10–25 s com SD 1.5 e 40–70 s com SDXL (MEASUREMENTS 7cf). Numa
multidão, um rosto minúsculo é pintado junto com a cabeça, então um pedestre borrado pode virar outra pessoa. Só para
modelos SD 1.5 e SDXL no motor Diffusers, em Texto para imagem e Imagem para imagem.

![Refinar rostos](../screenshots/pt-BR/generate_face_detail.jpg)

### Trocar de modelo

O primeiro modelo de uma página traz seus próprios passos, guidance e tamanho. Depois disso, escolher outro modelo
mantém os ajustes, para que os modelos possam ser comparados com os mesmos valores:

- **Passos, guidance, seed e tamanho** ficam como estão. Quando diferem do que o novo modelo sugere, um **!** laranja
  aparece acima dos controles deslizantes ao lado de **Padrões do modelo**: o ponteiro sobre ele mostra a sugestão
  (*Este modelo sugere 4 passos e guidance 0, 1024×1024*), e o botão a aplica.
- **De onde vem a sugestão**: se o cartão do modelo os nomeia, os passos, a guidance, o sampler, o percurso de sigmas
  e o prompt negativo de quem o fez são lidos na importação e passam a ser os valores próprios do modelo; o aviso
  nomeia então também o sampler (*Quem o fez recomenda o sampler DPM++ SDE Karras.*), e **Padrões do modelo** o aplica
  junto com o resto. Um modelo cujo cartão nada diz mantém os valores que o VulKara tem para a sua família.
- **Valores para os quais o modelo não foi feito** recebem um **!** laranja ao lado de *Passos* ou *Guidance*, com um
  botão que aplica o valor próprio do modelo: passos acima do dobro do que um modelo destilado espera (*Feito para 4
  passos: mais passos demoram mais sem dar uma imagem melhor.*), guidance num modelo que não tem guidance (FLUX.1
  [schnell], um FLUX.2 [klein] destilado) e guidance acima de 1 num modelo feito sem ela (SDXL Turbo, Z-Image-Turbo,
  Chroma1-Flash), em que cada passo roda duas vezes. Na Tela, o **!** aparece ao lado de *Passos*.
- Só muda um **tamanho** que o novo modelo não consegue calcular, para o mais próximo que ele consegue nas mesmas
  proporções (SD 1.5 vai até 768 px). De volta a um modelo que consegue, o tamanho escolhido antes retorna, a menos que
  você o tenha mudado nesse meio-tempo.
- **Sampler**: o sampler escolhido continua escolhido. Um modelo que não o tem roda com o seu padrão; um **!** laranja
  ao lado de *Sampler* avisa isso quando o ponteiro está sobre ele. Voltar ao modelo anterior o traz de volta.
- **Só os samplers do criador**: quando o cartão do modelo nomeia os samplers com que o criador o usa, a lista mostra
  só esses, com *Padrão* (o recomendado) primeiro; um (i) ao lado de *Sampler* avisa isso. Um cartão que não nomeia
  nenhum mantém a lista completa.
- O que o novo modelo não aceita é retirado: LoRAs de outra família e um tipo de controle que ele não tem. O prompt
  negativo próprio de um modelo só é preenchido quando o campo está vazio.
- Um modelo que o app reconheceu, mas ainda não consegue executar, avisa isso na página antes que qualquer coisa seja
  enviada.

### Imagens de controle (ControlNet)

**Controle** mantém a composição de uma imagem de controle:

![Uma pose desenhada no Editor de pose (esquerda) e a imagem SDXL feita com ela (direita)](../images/controlnet_example.jpg)


| Tipo | Imagem de controle | SD 1.5 | SDXL | SD 3.5 M | SD 3.5 L | FLUX.1 |
| --- | --- | :-: | :-: | :-: | :-: | :-: |
| Pose | um esqueleto do [Editor de pose](#11-editor-de-pose) ou uma foto cuja pose é detectada | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | | | <img src="../icons/check.svg" width="14" height="14" alt="sim"> |
| Profundidade | um mapa de profundidade ou uma foto cuja profundidade é estimada | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | <img src="../icons/check.svg" width="14" height="14" alt="sim"> |
| Bordas (Canny) | bordas brancas sobre preto ou uma foto cujas bordas são traçadas | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | <img src="../icons/check.svg" width="14" height="14" alt="sim"> |
| Line art | um desenho de linhas ou uma foto transformada em um | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | | | <img src="../icons/check.svg" width="14" height="14" alt="sim"> |
| Rabisco | um esboço rápido ou uma foto reduzida a um | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | | | <img src="../icons/check.svg" width="14" height="14" alt="sim"> |
| Tile | uma imagem cujo conteúdo é mantido enquanto os detalhes são repintados | | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | | <img src="../icons/check.svg" width="14" height="14" alt="sim"> | |

- Deixe **É uma foto: prepará-la antes** ativado quando a imagem de controle for uma foto normal. Desative quando a
  imagem de controle já for um esqueleto, um mapa de profundidade ou uma imagem de bordas.
- **Modelo de profundidade** (com Profundidade e uma foto): *Small* (rápido, padrão) ou *Base* (bordas mais finas: cabelo, plantas, postes finos; 0,2 s, baixado uma vez, 390 MB, licença não comercial).
- **Peso** (0–2) define o quanto o resultado segue rigorosamente a imagem de controle.
- O modelo de controle é baixado na primeira vez que é usado.

### Texto e layouts (MOSS-Image)

O MOSS-Image escreve texto na imagem (inglês e chinês): entre aspas, com quebras de linha onde couberem. Um layout fixa
onde cada coisa fica: o prompt é então o JSON que o nó *MOSS-Image Layout Prompt* do ComfyUI escreve, com uma descrição
da imagem inteira e uma entrada por caixa. Uma caixa é `[cima, esquerda, baixo, direita]` em pixels a partir do centro da
imagem (um pôster de 768 px vai de −384 a 384); uma entrada é `text` (com o texto a escrever), `object` ou `character`:

```json
{"summary":{"caption":"A poster for a bakery, warm morning light, clean typography"},
 "items":[{"label":"text","caption":"headline in bold serif letters","text":"FRESH BREAD","bbox":[-340,-300,-220,300]},
          {"label":"object","caption":"a round loaf of sourdough bread on a wooden board","bbox":[-150,-250,250,250]},
          {"label":"text","caption":"small caption line","text":"baked every morning","bbox":[300,-200,360,200]}],
 "bbox_coord_space":"abs_centralized","bbox_format":"yxyx"}
```

Cole como prompt: a imagem segue as caixas. Imagem para imagem e LoRAs funcionam como nos outros modelos (o ComfyUI
mapeia as camadas de uma LoRA nos arquivos fundidos do modelo).

### Design e texto (Ming-Image)

O Ming-Image 0.2 Design (inclusionAI, MIT) é feito para design: pôsteres, imagens de produto, rascunhos de interface e
texto em imagens. Coloque cada palavra que deve aparecer entre aspas e diga o que ela é (título, subtítulo, botão) e
como ela fica. Ele roda com o ComfyUI e os ajustes do fabricante, 12 passos e guidance 1 (portanto sem prompt negativo),
em 1024 px em Macs com 16 ou 24 GB e em 2048 px a partir de 32 GB. Num Mac mini M4 com 16 GB uma imagem a 1024 px leva
cerca de 7 minutos (cerca de 21,5 s por passo); lá o codificador de texto (12,8 GB) pode usar o swap enquanto lê um
prompt novo, o que o cartão mostra com um **!** laranja e o trabalho anota. O mesmo prompt de novo é mais rápido.
Imagem para imagem funciona: com força 0,5 ele mantém o layout da foto e muda a luz e a estação, com 0,8 pinta uma cena
nova no mesmo layout. LoRAs não são oferecidas para o Ming-Image: as LoRAs dele não se distinguem das do Z-Image.

Uma parte de imagem que você mesmo importa (um arquivo GGUF, o arquivo bf16 ou int8 da Comfy-Org) é reconhecida como
Ming-Image e recebe o codificador de texto e o VAE do repositório da Comfy-Org. Arquivos do Ming que um VulKara anterior
tomou por Z-Image são reclassificados como Ming-Image no próximo início: o codificador de texto e o VAE são baixados
antes da primeira imagem, e as partes do Z-Image de que o modelo não precisa mais vão para a Lixeira.

## 4. Estilos

![Estilos](../screenshots/pt-BR/styles.jpg)

Um estilo envolve o prompt com palavras que definem o visual. Para alguns estilos, ele também adiciona palavras a
*Fora da imagem*. O seletor mostra uma imagem de prévia para cada estilo. Os cabeçalhos com moldura laranja agrupam os
estilos:

| Grupo | Estilos |
| --- | --- |
| **Foto** | Realçar, Fotográfico, Cinematográfico, Filme analógico, Preto e branco, Romântico |
| **Ilustração** | Anime, Arte digital, Quadrinhos, Arte de fantasia, Ficção científica, Line art |
| **Estilizado** | Neon punk, Isométrico, Pixel art, Textura contínua |
| **3D e artesanato** | Modelo 3D, Low poly, Origami, Massinha |

*Sem estilo* usa o prompt como foi escrito. O estilo é salvo com cada tarefa, então *Usar estes ajustes* o traz de volta
depois.

<table>
<tr>
<td><img src="../images/lighthouse.jpg" alt="Cinematográfico"><br><sub><b>Cinematográfico</b>: um farol numa costa rochosa na hora dourada</sub></td>
<td><img src="../images/cabin.jpg" alt="Filme analógico"><br><sub><b>Filme analógico</b>: uma pequena cabana de madeira à beira de um lago na montanha</sub></td>
</tr>
<tr>
<td><img src="../images/fox.jpg" alt="Arte digital"><br><sub><b>Arte digital</b>: uma raposa vermelha sentada numa floresta com neve</sub></td>
<td><img src="../images/astronaut.jpg" alt="Arte de fantasia"><br><sub><b>Arte de fantasia</b>: um astronauta cuidando de uma estufa na Lua</sub></td>
</tr>
</table>

<sub>Todas feitas com Juggernaut XL v7, 25 passos, guidance 6.</sub>

## 5. Imagem para imagem

![Imagem para imagem](../screenshots/pt-BR/image.jpg)

Transforma uma imagem existente numa nova: outra estação do ano, outro estilo, um esboço transformado em pintura.

- **Escolher uma imagem**: clique no campo ou solte um arquivo de imagem nele (PNG, JPEG, WebP ou BMP). O clique abre o
  seletor de imagens: seus resultados do histórico, os mais novos primeiro, com uma busca (prompt, modelo, página) e um
  filtro *Favoritos*; um clique escolhe uma imagem. **Do disco …** abre a caixa de diálogo de arquivos em vez disso.
- **Ampliar a visualização da imagem** (aqui e em Inpainting, Melhorar, Ampliar e Restaurar, também ao pintar uma
  máscara ou selecionar objetos): ⌘ + rolagem ou pinça aproxima em direção ao ponteiro, até 800 %; a rolagem então move
  a imagem, assim como arrastar com Espaço pressionado ou o botão do meio do mouse. Os pequenos controles no canto
  inferior direito (aparecem quando o ponteiro está sobre a imagem) afastam, aproximam e ajustam de novo. Pintar e
  clicar continuam funcionando com a imagem aproximada.
  Em Ampliar e Melhorar, em Revelar (exceto ao cortar) e na visualização grande você também pode arrastar com o
  mouse uma imagem aproximada; um clique continua sendo um clique.
  **⌘+**, **⌘−** e **⌘0** aproximam, afastam e ajustam a imagem enquanto o ponteiro está sobre ela (⌘= também
  funciona, como em um teclado americano); com o ponteiro em outro lugar, eles dão zoom na janela como antes. O mesmo vale na
  pré-visualização de Revelar e na visualização grande.
- **Alteração** (0,05–1): o quanto o resultado se afasta da imagem. Com 0,3 as cores e os detalhes mudam; com 0,6 o
  motivo muda enquanto a composição se mantém; acima de 0,8 resta pouco da imagem. Os modelos FLUX.2 e Qwen-Image 2.1
  não usam este controle deslizante; eles usam a imagem como referência. O Fibo 2.0 também não: ele muda a imagem como
  o prompt diz (*transforme em uma noite com neve*), e o resto fica igual. Em **Mais imagens** ele aceita até três
  imagens a mais: no prompt a imagem acima é <image_1> e estas são <image_2> a <image_4> (*vista a pessoa de <image_1>
  com o vestido de <image_2>*). Cada imagem a mais deixa os passos mais longos e usa mais memória: com quatro imagens
  um passo leva de 3,5 a 4 vezes mais que com uma (de 20 a 23 minutos por edição a 1024 px em um M2), no ComfyUI com
  cerca de 5 GB a mais de memória, no MLX com cerca de 2 GB a mais.
- **Manter a imagem (FLUX.2 [klein] 4B)**: muda só o que o prompt pede e mantém o resto: a mesma costa numa noite
  de neve, um casaco vermelho sem nenhuma outra mudança. Sem a opção, o klein pinta a imagem de novo (outra costa,
  outro fundo). Uma mudança forte de estilo fica mais leve (uma aquarela a partir de uma foto fica perto da foto). Usa
  a LoRA de consistência de lrzjason com metade da força (Apache-2.0, 0,4 GB, baixada no primeiro uso); desligada no
  início. Cerca de 0,3 GB a mais de memória; o 9B edita sem ela.
- **Prompt a partir da imagem**: escreve um prompt para a imagem escolhida: tema, cenário, luz, cores, estilo e câmera
  em um parágrafo em inglês, que você pode mudar antes de criar. Quem faz isso é o Qwen3-VL 2B (Qwen, Apache-2.0),
  neste Mac, em cerca de 15 s em um Mac mini M4; ele é baixado uma vez (4,1 GB), o modelo de imagem carregado é
  liberado para isso e o botão espera enquanto um trabalho está em andamento. Um prompt que já está no campo só é
  substituído depois de uma pergunta. As cores de uma foto em preto e branco são um palpite (chamou uma sebe cinza de
  verde-escura). Não está na interface web remota.
- O resultado tem as proporções da imagem. Para um tamanho diferente, marque **Tamanho próprio em vez das proporções da
  imagem**.
- Todos os outros ajustes funcionam como em [Texto para imagem](#3-texto-para-imagem).

<table>
<tr>
<td><img src="../images/lighthouse.jpg" alt="antes"><br><sub>Texto para imagem</sub></td>
<td><img src="../images/lighthouse_snow.jpg" alt="depois"><br><sub>Imagem para imagem, alteração 0,6: <i>the same lighthouse in a snow storm</i></sub></td>
</tr>
</table>

## 6. Inpainting

![Inpainting](../screenshots/pt-BR/inpaint.jpg)

Repinta uma parte de uma imagem e mantém o resto.

1. Escolha a imagem.
2. **Pintar** sobre a parte que deve mudar. **Apagar** retira a pintura. **Tamanho** define o pincel (1–30 % do lado
   menor da imagem). O botão de seta desfaz a última etapa, e a lixeira remove toda a pintura. Uma linha fina branca e
   preta em volta do laranja mostra a borda da máscara em imagens claras e escuras.
3. Descreva o que deve aparecer na parte pintada, ou deixe o prompt vazio para apenas remover algo.
4. **Alteração** (padrão 100 %): valores menores mantêm mais do que já existe.

![Selecionar motivo](../screenshots/pt-BR/inpaint_select.jpg)

**Selecionar motivo** encontra o motivo da imagem (uma pessoa, um animal, um objeto em primeiro plano) com o Apple
Vision neste Mac, sem download, e o adiciona à máscara: em menos de um segundo, alguns segundos na primeira vez após
iniciar. **Selecionar com clique** seleciona o que você clica com o SAM 2.1, a ferramenta de seleção da página
Melhorar (instale-a lá primeiro): um clique adiciona, ⌥-clique retira, e a seleção é refeita com todos os cliques da
série. Ambos se somam ao que foi pintado; **Pintar** e **Apagar** funcionam por cima como de costume, e o botão de seta
desfaz uma seleção ou um clique de cada vez. Uma imagem sem motivo claro (uma paisagem) mostra um aviso no lugar;
então pinte a máscara ou selecione com clique. Ambos funcionam enquanto um trabalho roda, e nenhum está na interface
web remota.

![Vários motivos, um retirado](../screenshots/pt-BR/inpaint_subjects.jpg)

Com **vários motivos** (garrafas, pratos, pessoas afastadas) cada um ganha o seu próprio contorno e **Selecionar
motivo** fica ligado: um clique em um motivo o retira da seleção, outro clique o adiciona de volta; um motivo retirado
mantém um contorno pontilhado, e o botão de seta desfaz esses cliques um de cada vez. **Pintar**, **Apagar** ou
**Selecionar com clique** encerram isso; **Selecionar motivo** liga de novo enquanto a seleção de motivos for o último
passo. Pessoas sentadas muito próximas costumam ser detectadas como um só motivo; então selecione uma delas com
clique. **Selecionar com clique** pega primeiro o objeto inteiro (a pessoa toda, não só o rosto clicado); outro clique
no mesmo ponto pega uma parte menor (o tronco, depois o rosto), e mais um volta ao todo. Na página Melhorar funciona
do mesmo jeito.

![Remover](../screenshots/pt-BR/inpaint_remove.jpg)

**Repintar | Remover**: **Remover** tira o objeto pintado sem prompt nem modelo de imagem; o lugar é preenchido a partir
do entorno.

- **Rápido**: LaMa, cerca de um segundo na CPU; melhor para objetos pequenos sobre um fundo calmo.
- **Minucioso**: RORem, um modelo treinado para remover objetos (Apache-2.0, 6,5 GB, baixado uma vez após uma pergunta).
  Cerca de 25 s com o carregamento e 9 GB de memória em um Mac mini com 16 GB; ele libera antes o modelo de imagem
  carregado. Pinta um fundo plausível em áreas grandes.
- **Auto** (padrão): com o ObjectClear baixado, sempre **Com sombras**: em 28 imagens com prédios e ruas, o LaMa e o RORem deixaram a sombra escura sob os carros, mesmo pequenos (MEASUREMENTS 7cb). Sem ObjectClear: LaMa abaixo de 15 % da imagem, RORem acima. Sem RORem, Auto também preenche áreas grandes com LaMa.
- **Com sombras**: ObjectClear, um modelo treinado para remover um objeto junto com a sombra e o reflexo dele (7,3 GB,
  baixado uma vez após uma pergunta). Pinte o objeto: uma sombra no chão ou um reflexo mais escuro que encoste nele some
  junto; pinte também um reflexo claro. Fora da parte pintada ele só substitui o que fica mais claro, como uma sombra.
  Pessoas que o Apple Vision encontra e que você não pintou ficam como estão (até quatro, sobretudo as da frente). Uma pessoa logo ao lado do objeto ainda pode ficar borrada: o ObjectClear pinta a borda suave da parte pintada a partir da sua própria imagem menor; use Minucioso ou Comparar ali. De vez em quando, sobretudo com a parte pintada de forma grosseira, o ObjectClear pinta o objeto de novo em vez de removê-lo; o VulKara percebe isso e preenche a parte de novo como o Auto sem ObjectClear (a nota do trabalho informa). Rostos de outras pessoas ficam como estão quando o detector de rostos de Restaurar está baixado e os encontra; um
  rosto cujos olhos, nariz ou boca você pinta conta como pintado. Cerca de 1–1,5 min por imagem com o carregamento e cerca de 8 GB de memória em um Mac mini com 16 GB; ele libera
  antes o modelo de imagem carregado. Use-o quando com os outros métodos fica uma mancha escura ou um reflexo; em
  imagens sem sombra ele não traz nada a mais que o Minucioso. A licença dele (S-Lab License 1.0) só permite uso não
  comercial.
- **Comparar**: uma imagem com cada método deste Mac (Rápido, e Minucioso e Com sombras quando baixados), lado a lado
  nos resultados, para ficar com a melhor. Todo método inventa algo de vez em quando, mais em áreas grandes: uma mesa
  que continua onde terminava, um objeto que nunca existiu. Remover um objeto de cada vez também ajuda. Depois de
  Comparar não aparece Remover de novo: abra a imagem que você vai manter e continue a partir dela.

A parte pintada é ampliada em 1,5 % do lado maior da imagem, suas cores são ajustadas ao entorno e ela é mesclada
suavemente; fora dela a imagem fica como está. A sombra do objeto só some se também for pintada, ou com **Com sombras**.
**Remover de novo** remove mais uma vez no último resultado com a mesma máscara, para restos. Na interface web remota,
RORem e ObjectClear só podem ser baixados no Mac.

Os modelos que fazem inpainting são SD 1.x, SD 2.x, SDXL, SD 3.5, FLUX.1, Chroma, Qwen-Image, Z-Image, FLUX.2 [klein] e
Fibo 2.0. O *SDXL Inpainting* (nos modelos recomendados) é treinado para isso e integra o novo de forma limpa, cerca de
1½ minuto por imagem em um Mac mini com 16 GB; o FLUX.2 [klein] 4B leva cerca de 2 minutos e pinta mais detalhes; o *FLUX.1 Fill [dev]* (também recomendado, precisa de um token do Hugging Face) integra melhor, cerca de 13–14 minutos. Com o FLUX.1 [dev] ou [schnell] a página avisa que pode ficar um contorno fraco da parte pintada. Com o
prompt vazio a parte pintada é removida: o LaMa a preenche primeiro a partir do entorno e o modelo só a refina
(**Alteração** no máximo 40 %), assim nada novo é inventado ali. O Fibo 2.0 repinta a parte pintada como o prompt diz (*uma pequena cabana
vermelha*) e não usa **Alteração**; fora da máscara a imagem fica igual, pixel por pixel.

## 7. Tela de IA

![Tela de IA](../screenshots/pt-BR/canvas.jpg)

Uma superfície infinita na qual imagens são pintadas, estendidas e repintadas. O **quadro** laranja marca onde a
próxima imagem aparece. O que **Gerar** faz depende do que está dentro do quadro:

| No quadro | Resultado |
| --- | --- |
| nada | uma imagem nova |
| parte de uma imagem | a parte vazia é preenchida de modo a continuar a imagem (outpainting) |
| uma imagem com traços de máscara | a parte com máscara é repintada |
| uma imagem sem traços de máscara | uma variação (com **Alteração** 0,1–0,9) |

O painel sempre explica qual dessas opções vai acontecer.

**Ferramentas e teclas:**

| | |
| --- | --- |
| **Mover** (V) | Arraste uma imagem para movê-la. Arraste um canto da imagem selecionada para redimensioná-la: o canto oposto fica no lugar e as proporções são mantidas (segure ⇧ para proporções livres); o tamanho aparece abaixo dela. Arraste a borda do quadro, ou uma parte vazia dele, para mover o quadro (ele se alinha a 8 px). Arraste um espaço vazio para mover a visualização. |
| **Ajustar ao quadro** | Deixa a imagem selecionada tão grande quanto cabe no quadro, centralizada, com as proporções mantidas. |
| **Cantos do quadro** | As alças redondas nos cantos do quadro o redimensionam livremente: o canto oposto fica no lugar, os lados se alinham a 64 px, de 256 a 2048 px e no máximo o dobro dos pixels do modelo (SDXL: cerca de 2 megapixels), para que um Mac de 16 GB dê conta. O quadro passa a mostrar *livre*; um botão de proporção o redimensiona de novo. |
| **Pincel de máscara** (B) | Pinte a parte a ser repintada dentro do quadro. O tamanho do pincel vai de 8 a 200. |
| Rolagem / pinça, ⌘ + rolagem | A rolagem move a visualização; a pinça ou ⌘ + rolagem aplica zoom (5 %–400 %). |
| ⌫ | Remove a imagem selecionada. |
| ⌘Z | Desfazer (até 50 passos). |
| **Mostrar tudo** | Ajusta a visualização a todas as imagens. |

- **Adicionar imagem** coloca uma imagem no quadro, escolhida no seletor de imagens (do histórico ou do disco).
- Abaixo da superfície, uma faixa mostra a fila e os resultados recentes desta página, como nas outras páginas: uma
  tarefa em espera ou em andamento com seu progresso, uma imagem pronta para abrir na visualização grande. Uma imagem
  pronta também aparece na superfície, onde estava o quadro.
- **Exportar PNG** salva todas as imagens como um único arquivo PNG.
- **Quadro** define as proporções: 1:1, 3:4, 4:3, 16:9 ou 9:16, ou arraste os cantos do quadro para qualquer tamanho.
- Estender precisa de um modelo SDXL, SD 3.5, FLUX.1, Chroma ou Z-Image, ou de um modelo de inpainting. Os outros modelos são marcados com *(só imagens
  novas)*.
- **Estender com o FLUX.2 [klein] 4B** usa o LoRA de outpainting da fal (73 MB, baixado na primeira vez): a parte nova
  continua as linhas, a luz e as pessoas da imagem, também uma pessoa cortada pela borda. A própria imagem fica igual
  pixel a pixel, só a parte nova é pintada; o prompt é opcional e é acrescentado ao do LoRA. Cerca de 105–125 s e
  10 GB num Mac mini com 16 GB. Bordas muito largas (um quarto da imagem em cada lado) podem desviar na cor. Com o
  FLUX.2 [klein] 9B escolhido, a extensão sem LoRAs próprios roda num klein 4B instalado com o LoRA (o 9B deixou a
  borda borrada em 7 de 10 imagens de teste); a nota do trabalho informa isso. Com LoRAs próprios ou sem um
  klein 4B, o 9B estende sozinho, sem a borda borrada.

  ![Estender com o FLUX.2 [klein] 4B](../screenshots/pt-BR/canvas_extend.jpg)
- A tela, incluindo suas imagens, visualização, prompt e modelo, é mantida depois de reiniciar.

## 8. Vídeo

![Vídeo](../screenshots/pt-BR/video.jpg)

Cria um vídeo curto. Dois tipos de modelos fazem isso (Modelos → Recomendados):

- **LTX-2.3** (runtime MLX): um vídeo **com som**, só a partir do prompt ou de uma imagem inicial. O Gemma 3 12B lê o
  prompt; é um modelo auxiliar de 8,1 GB, baixado uma vez com o botão ao lado de Gerar (ou na página Modelos). Num
  Mac mini M4 com 16 GB, um clipe de dois segundos em 896 × 512 levou cerca de 5 minutos e um de cinco segundos cerca
  de 10; ocupou de 8 a 9,6 GB.
- **LTX-2.5** (runtime MLX): o LTX mais recente, também com som, a partir do prompt ou de uma imagem inicial, até
  720p. O codificador de texto (Gemma 4) vem no pacote (30,2 GB), não há modelo auxiliar; o pacote tem acesso
  restrito: aceite antes a licença no Hugging Face; é necessário um token de acesso. Num Mac mini M4 com 16 GB, um clipe
  de dois segundos levou cerca de 5 minutos, um de cinco segundos de 8 a 10 e um de 20 segundos de 35 (768 × 512) a
  52 minutos (704 × 704); ocupou de 9,1 a 9,7 GB com qualquer duração. Licença: LTX-2.x Community License, gratuita
  abaixo de US$ 10 milhões de receita anual.
- **Wan 2.2** (runtime ComfyUI): a partir de uma imagem inicial, sem som. Num M2 com 24 GB, um clipe de um segundo em
  480p levou cerca de 8 minutos e um de cinco segundos 110 minutos (Wan 2.2 14B, 4 passos); o motor ocupou de 7 a
  10 GB.

- **Imagem inicial**: o primeiro quadro; o vídeo recebe as proporções dela. O Wan precisa de uma, o LTX-2.3 e o LTX-2.5
  também começam só com o prompt.
- **Prompt**: o que acontece, como movimento, câmera, clima e, no LTX, o som: *a red fox trots through fresh snow
  at sunrise, soft crunching footsteps and distant birdsong*.
- **Duração**: 1–5 segundos, com o LTX-2.3 e o LTX-2.5 até 20 segundos (num Mac mini M4 com 16 GB, 10 s levaram cerca de 15 minutos e 20 s cerca de 35 em 768 × 512; o LTX-2.5 em 704 × 704 cerca de 21 e 52; a memória continua a mesma).
- **Automática** (só LTX-2.5, desligada de início): o modelo escolhe a duração a partir da descrição, no máximo a duração máxima do Mac (20 s); enquanto isso o controle deslizante fica parado. No teste escolheu de 3,7 a 5,7 s para três prompts, cerca de 8 a 11 minutos cada.
- **Quadros por segundo** (LTX-2.3, LTX-2.5): 24 ou 30 fps.
- **Resolução**: 480p ou 720p, com o LTX-2.3 ou o LTX-2.5 num Mac a partir de 24 GB também 1080p (o LTX-2.5 ali até 10 s: num MacBook Pro M2 com 24 GB, 5 s em 1080p levaram 75 minutos; o LTX arredonda os lados para passos de 64 px; com 16 GB, 1080p usou toda a memória e cerca de uma hora para 5 s).
- **Com som** (LTX-2.3, LTX-2.5): desligado, cria o vídeo sem faixa de som.

## 9. Ampliar

![Ampliar](../screenshots/pt-BR/upscale.jpg)

Amplia uma imagem 2× ou 4× e acrescenta detalhes, usando o Real-ESRGAN x4plus (64 MB, BSD-3, baixado no primeiro uso)
através do runtime ComfyUI.

- **Ampliar**: botões predefinidos ×1,5, ×2, ×2,2, ×2,5, ×3, ×3,5 e ×4, e um controle deslizante em passos de 0,1 para
  qualquer valor intermediário. O modelo sempre trabalha em 4×; um fator menor reduz o resultado depois (mais limpo do
  que ampliar normalmente).
- Uma imagem com mais de 2048 px no lado maior é primeiro reduzida a 2048; o resultado continua sendo o fator escolhido
  vezes a sua imagem, até quatro vezes a imagem reduzida (a nota do resultado avisa isso).
- A visualização grande de qualquer imagem tem um botão **Ampliar** que envia a imagem para cá.

### Melhorar: ferramentas de foto

![Melhorar](../screenshots/pt-BR/enhance.jpg)

**Melhorar** (em Editar) trabalha numa foto com modelos pequenos neste Mac: sem prompt, sem modelo de difusão, e
cada resultado passa pela fila, pelo filtro de conteúdo e pelo histórico como qualquer outro. A lista à direita mostra
cada ferramenta com algumas palavras e onde ela roda: **GPU** (os pesos PyTorch originais via spandrel) ou **CPU** (um
modelo ONNX), numa etiqueta violeta ou verde-azulada. O selo (i) dela traz o resto: o modelo, o que ela faz em
detalhes, limites de tamanho e tamanho do download e, abaixo de uma linha, a licença, a nota dela e a fonte.

| Ferramenta | O que faz | Roda em | Tamanho · licença |
| --- | --- | --- | --- |
| **Linhas convergentes** | endireita as verticais convergentes de prédios fotografados de baixo ou de cima, sem modelo; os cantos vazios são recortados. **Intensidade** define quanto (70–90 % costuma parecer mais natural). Uma foto sem verticais claras, ou tirada quase na vertical para cima, fica como está | CPU | embutida · VulKara |
| **Horizonte** | endireita uma foto torta (horizonte, margem de água, edifícios), sem modelo. **Automático** mede a inclinação a partir das linhas longas da foto; desligado, você ajusta o **Ângulo** manualmente (±15°, passos de 0,1°). Uma foto sem horizonte claro nem verticais claras fica como está, e o resultado avisa | CPU | integrada · VulKara Um horizonte enevoado (céu cinza sobre mar cinza) muitas vezes não é encontrado: então ajuste o ângulo manualmente. |
| **Distorção da lente** | remove a distorção de barril (grande-angulares, câmeras de ação) e de almofada, também em JPEG, HEIC e PNG, sem RAW. **Automático** a mede a partir das linhas retas longas da foto; desligado, o controle **Intensidade** (de −100 a +100; 0 = nada, mais = barril, menos = almofada) a ajusta manualmente. Uma foto sem linhas retas longas fica como está; fotos olho de peixe não são para isso | CPU | integrada · VulKara |
| **Nitidez (NAFNet)** | remove o desfoque de fotos tremidas ou levemente fora de foco | CPU | 92 MB · MIT |
| **Reduzir ruído (SCUNet)** | remove o ruído de fotos reais (ISO alto, pouca luz) | GPU | 72 MB · Apache-2.0 |
| **Ampliar ×4 (SwinIR)** | amplia fotos reais quatro vezes e recria detalhes finos; uma imagem com mais de 2048 px no lado maior é primeiro reduzida a 2048 (a nota do resultado avisa isso), então os resultados chegam a no máximo 8192 px | GPU | 67 MB · Apache-2.0 |
| **Limpeza de JPEG (FBCNN)** | remove os blocos e halos de compressão JPEG forte; detecta a qualidade sozinha | GPU | 288 MB · Apache-2.0 |
| **Remover fundo (BiRefNet)** | o motivo principal sobre um fundo transparente, ou a máscara dele | CPU | 115 MB · MIT |
| **Selecionar objetos (SAM 2.1)** | clique no que deve ser selecionado (⌥ + clique no que não faz parte) | CPU | 155 MB · Apache-2.0 |

- **Bordas** (Linhas convergentes, Horizonte e Distorção da lente): ao girar ou endireitar uma foto ficam cantos vazios. **Cortar** (padrão) as corta, a foto fica um pouco menor. **Preencher** deixa o LaMa, o modelo de Restaurar, pintá-los a partir da imagem; funciona até cerca de 12 % de área vazia, com mais a foto é cortada e o resultado avisa (o mesmo se o modelo não puder ser carregado). O LaMa é baixado uma vez (0,2 GB) no primeiro uso. **Transparente** deixa os cantos vazios (um PNG com cantos transparentes); o botão **Preencher bordas com um modelo de imagem** sob o resultado abre então o [Inpainting](#6-inpainting) com a imagem e os cantos vazios como máscara. Transparente é oferecido para uma só imagem, não em lote. Preencher funciona bem em céu e áreas semelhantes; em edifícios junto à borda a área preenchida pode parecer leitosa, e aí Cortar ou um modelo de imagem é melhor.
- **Automático** (Horizonte, Distorção da lente) trabalha imagem a imagem, também em lote; um ângulo ou uma intensidade ajustados manualmente valem para todas as imagens. O que foi medido está na nota do resultado (por exemplo *Horizonte nivelado em 2,3°*).

![Melhorar: Horizonte, Distorção da lente e Bordas](../screenshots/pt-BR/enhance_geometry.jpg)

- **Baixar** busca uma ferramenta uma única vez de quem a publica, numa versão fixa e verificada (um commit do Hugging
  Face ou um arquivo de release do GitHub com seu checksum); as seis são de uso livre, também comercial. O ícone da
  lixeira move uma ferramenta instalada para a Lixeira. As ferramentas de GPU precisam do runtime Diffusers com
  spandrel: um runtime mais antigo oferece a atualização em Ajustes → Runtimes.
- **Intensidade** mistura o resultado de Nitidez, Reduzir ruído ou Ampliar com o original (100 % = só o resultado da
  ferramenta).
- **Qualidade JPEG** (Limpeza de JPEG): *Auto* deixa a ferramenta estimar o quanto a imagem foi comprimida. Botões de
  10–90 e um controle deslizante a definem manualmente: uma qualidade menor limpa com mais força (blocos, halos, mas
  também detalhes finos), uma maior com mais suavidade.
- **Caráter** (Reduzir ruído): *Natural* mantém a foto fiel; *Nítido* usa os pesos GAN do SCUNet, mais nítido, com
  textura fina inventada onde havia ruído. Nítido é baixado uma vez (72 MB) no primeiro uso.
- **Caráter** (Ampliar ×4): *Padrão* é o SwinIR; *Natural (lento)* usa o 4xBHI_dat2_real de Philip Hofmann
  (CC BY 4.0), que mantém a textura mais natural (asfalto, tijolo, folhagem), mas leva cerca de três vezes mais tempo;
  em imagens com muito ruído pode transformar o ruído numa grade fina, aí o Padrão é melhor. É baixado uma vez
  (140 MB) no primeiro uso. Num Mac mini de 16 GB uma foto de 512 px virou 2048 px em cerca de 24 s,
  incluindo o primeiro download (MEASUREMENTS 7ce).

  ![Ampliar ×4 com Natural (lento)](../screenshots/pt-BR/enhance_natural.jpg)

- *Detalhado (IA, muito lento)* usa o SeedVR2-3B da ByteDance Seed (Apache-2.0), um modelo de difusão que roda no
  ambiente MLX: reconstrói rostos, folhagem e estruturas finas bem melhor que os outros dois, mas **inventa
  detalhes**: letras, placas de carro e estruturas pequenas podem sair diferentes da foto (o **!** ao lado de Caráter
  avisa). Não use para documentos, textos ou fotos de prova. É baixado uma vez (7,3 GB) no primeiro uso; o modelo de
  imagem carregado antes é liberado enquanto ele trabalha. Num Mac mini de 16 GB uma foto de 512 px virou 1024 px em
  cerca de 40 s e 2048 px em cerca de 2 minutos, com no máximo 11,3 GB de memória; o resultado tem no máximo 2048 px no
  lado maior (MEASUREMENTS 7cl).

  ![Ampliar ×4 com Detalhado (IA, muito lento)](../screenshots/pt-BR/enhance_detailed.jpg)

- **Caráter** (Remover fundo): *Padrão* é o BiRefNet; *Apple Vision (rápido)* usa o detector de motivos embutido no
  macOS, o mesmo de *Selecionar motivo* no pincel de máscara: cerca de 0,2 s em vez de 5 s e quase nenhuma memória em
  vez de cerca de 9 GB, nada para baixar. Com um motivo claro os dois recortam igualmente bem (a borda do Apple Vision é
  um pouco mais suave); com várias coisas ele mantém tudo o que está em primeiro plano (um grupo inteiro, o prato ao
  lado do copo), enquanto o BiRefNet pega o mais chamativo, e numa imagem sem um motivo claro não encontra nada e
  avisa: aí escolha Padrão (MEASUREMENTS 7cm).

  ![Remover fundo com Apple Vision (rápido)](../screenshots/pt-BR/enhance_vision.jpg)

**Várias imagens de uma vez.** *Várias imagens …* no campo de imagem vazio (ou mais de uma imagem arrastada para ele)
cria um lote: as imagens escolhidas, ou todas as imagens de uma pasta escolhida (sem subpastas), até 100, aparecem
como lista. Os ajustes à direita valem para cada uma; *Aplicar a todas* coloca um trabalho por imagem na fila, e eles
rodam um após o outro. *Cancelar o resto* tira os que ainda esperam. Uma imagem que a ferramenta não aceita (o Apple
Vision não encontra motivo) falha sozinha com a mensagem dela, as outras continuam. *Selecionar objetos* precisa de
cliques em cada imagem e por isso não funciona em lote. Num Mac mini de 16 GB, Reduzir ruído levou 66 s para 12
imagens de 1024 px.

![Um lote de imagens em Melhorar](../screenshots/pt-BR/enhance_batch.jpg)
- **Ampliar** (ferramentas que ampliam, como Ampliar ×4): os mesmos botões predefinidos e o mesmo controle deslizante da
  página Ampliar; o resultado tem essa quantidade de vezes o tamanho da sua imagem.
- **Remover fundo**: *Transparente* gera um PNG com fundo transparente, *Máscara* a máscara em preto e branco.
- **Selecionar objetos**: cada clique refina a seleção, que aparece sobre a imagem (todo o resto escurecido).
  **Recortar** e **Salvar máscara** criam uma imagem dela; **Pintar no Inpainting** abre a página Inpainting com a
  imagem e a seleção já pintada como máscara, pronta para ser pintada de novo.
- **Importar um arquivo de modelo**: outros modelos de foto, se a licença deles permitir. Pesos PyTorch (.pth,
  .safetensors) rodam na GPU quando o spandrel conhece a arquitetura (ESRGAN, SwinIR, HAT, DAT, NAFNet, SCUNet, FBCNN,
  SPAN, OmniSR e outras; imagem colorida na entrada e na saída, ampliando 1, 2, 3, 4 ou 8 vezes); arquivos .pth são lidos
  sem executar nenhum código que possam conter. Modelos ONNX rodam na CPU e são verificados antes: uma imagem na entrada
  (1 × 3 × altura × largura), uma imagem na saída (do mesmo tamanho ou 2, 3, 4 ou 8 vezes maior) ou uma máscara, valores
  0–1 ou 0–255; modelos com operadores próprios são recusados. Imagens grandes são processadas em blocos.
- Tempos aproximados num M2 para uma foto de 768 × 768: Limpeza de JPEG 2 s, Reduzir ruído 4 s, Remover fundo 8 s,
  Nitidez 15 s, Ampliar ×4 35 s; um clique ao selecionar, alguns centésimos de segundo.
## 10. Restaurar

![Restaurar](../screenshots/pt-BR/restore.jpg)

![Uma foto feita por IA, envelhecida e restaurada pelo VulKara: poeira e arranhões removidos, detalhes reparados, o rosto restaurado](../images/restore_example.jpg)

**Várias imagens de uma vez** também funciona aqui, como em Melhorar: cada imagem é restaurada inteira com as etapas e
a nota escolhidas (uma máscara pintada e a pré-visualização pertencem a uma imagem e ficam de fora; os rostos são
procurados em cada imagem). O modelo de IA é carregado uma vez para o lote inteiro: num Mac mini de 16 GB seis imagens
com *Danos graves* levaram 153 s a primeira e cerca de 120 s cada uma das outras.

![Um lote de imagens em Restaurar](../screenshots/pt-BR/restore_batch.jpg)

Restaura fotos antigas: dominantes de cor, cores desbotadas, imagens e rostos suaves e borrados, arranhões, vincos,
manchas, furos e preto e branco. Escolha a foto (ou solte-a sobre o campo) e pressione **Restaurar** ou ⌘↩. Uma foto em
preto e branco ou tonalizada é reconhecida e recebe *Colorir uma foto em preto e branco* ativado.

Uma foto com perfil de cor (Display P3, Adobe RGB ou HDR, como *Rec. 2020 PQ*, que alguns apps de ampliação e
iPhones gravam) é convertida primeiro para sRGB; lida sem o perfil, ela sairia sem vida e acinzentada. Isso vale para
todas as páginas que recebem uma imagem.

**Etapas** (qualquer combinação):

| Etapa | Como |
| --- | --- |
| **Corrigir dominante de cor e contraste** | Sem modelo: balanço de branco (uma dominante vermelha ou amarela é neutralizada; uma foto em preto e branco tonalizada fica cinza neutro), níveis e contraste local só no brilho. Os tons claros são comprimidos em vez de cortados, então um vestido branco mantém as dobras. **Intensidade** 20–100 % (padrão 80 %). |
| **Reparar danos (IA)** | Um modelo FLUX.2 edita a foto (Modelos → Recomendados: FLUX.2 [klein]). **Passos do modelo** 2–12. Sem pintura, ele repinta a foto inteira: roupas, folhas e fundos suaves ganham detalhes reais, mas os rostos podem virar os de outras pessoas; por isso, os rostos são tirados da foto antes do reparo quando *Restaurar rostos* está ativado. **LoRA de consistência (FLUX.2 [klein] 4B)**, ligada por padrão: a LoRA de lrzjason (Apache-2.0, 0,4 GB, baixada uma vez) mantém o reparo mais próximo da foto e os arranhões somem melhor; precisa de cerca de 1,7 GB a mais de memória. Outros modelos reparam sem ela. Com o FLUX.2 [klein] 9B e uma foto em preto e branco ou em sépia aparece um aviso: o 9B a tinge no reparo, o 4B com o LoRA de consistência mantém a cor dela. |
| **Remover poeira e arranhões** | Sem nenhum modelo seu: pontinhos e arranhões finos que se destacam de áreas calmas são encontrados e preenchidos a partir do que está em volta (LaMa). Folhas e tecidos não são tocados, nem os olhos e a boca. **Sensibilidade** 0–100 % (padrão 50 %); uma maior encontra pontinhos mais fracos e, de vez em quando, também um pequeno detalhe da foto (a prévia mostra isso). |
| **Reconstruir detalhes suaves (IA)** | O Real-ESRGAN (o auxiliar de Ampliar, 64 MB) reconstrói bordas e texturas da foto inteira: ela é reduzida na medida em que está suave (**Suavidade da foto** × 1,25–3, padrão × 2) e depois ampliada quatro vezes. **Intensidade** 20–100 %. Ele torna nítido o que a foto ainda mostra; a textura perdida por completo (tecido, folhas) só *Reparar danos (IA)* recria. |
| **Restaurar rostos (IA)** | O CodeFormer (0,4 GB, baixado uma vez) restaura rostos borrados, tirados da foto antes das etapas de IA. **Fiel à foto** 50–100 % (padrão 90 %): valores menores inventam mais detalhes. **Intensidade** 20–100 % (padrão 60 %). Rostos menores que cerca de 14 pixels não são tocados. A licença do CodeFormer só permite uso não comercial. **Modelo de rostos**: CodeFormer (padrão, mais nítido, mais contraste, alisa a pele mais velha) ou RestoreFormer++ (0,3 GB, baixado uma vez, Apache-2.0: mais suave, mantém mais as rugas dos rostos mais velhos; “Fiel à foto” não vale para ele). Os dois levam cerca de um terço de segundo por rosto. |
| **Colorir uma foto em preto e branco** | O DDColor (0,9 GB, baixado uma vez) adiciona cor ao brilho da foto, então nenhuma forma ou detalhe pode mudar. **Intensidade da cor** 50–150 %. |
| **Menos granulação, detalhes mais nítidos** | Sem modelo: o ruído do brilho é reduzido e as bordas ficam mais nítidas; a cor só é suavizada um pouco. **Intensidade** 10–100 %. |

**Os rostos** que o CodeFormer vai restaurar aparecem como quadros arredondados e numerados sobre a foto. Arraste um
quadro até o rosto quando a detecção errar, ou deixe um rosto de fora com o **×** dele; **Procurar de novo** traz os
quadros de volta. Os rostos são encontrados pelo YuNet (um pequeno detector de rostos, baixado uma vez).

**Tamanho do resultado**: *Igual à foto* ou *O dobro do tamanho*.

**Prévia** restaura só uma parte da foto, rapidamente: o que você ampliou (⌘ + rolar), senão o maior rosto (ou o
centro), no máximo 768 pixels. Ela não fica no histórico. Acima do campo da nota, o **controle de comparação** mostra a
prévia ou o resultado mais recente da foto sobre o original: à esquerda da linha a alteração, à direita o original;
arraste a linha (ou mova-a com ← → quando ela estiver em foco); ⌘ + rolar aplica zoom nos dois.

**Num Mac com 16 GB** o reparo por IA também funciona: ele pinta com cerca de um megapixel nas proporções da foto, e o
resultado é levado de volta ao tamanho da foto; assim, um escaneamento grande não precisa de mais memória do que uma
imagem comum do FLUX.2 [klein] (uma foto de 768 × 1024 com 12 GB mantidos livres: 5 minutos num M2).

**Pintar os danos**: com o pincel (como no Inpainting), pinte sobre arranhões, vincos, manchas e furos. Ali a IA
repara; no resto, a foto fica como está. Antes de a IA ver a foto, os pontos pintados são preenchidos a partir do
entorno pelo LaMa (um pequeno modelo de preenchimento, Apache 2.0, baixado uma vez; sem ele, é usado um preenchimento
mais simples), então o modelo só precisa refiná-los. Sem pintura, a IA pode mexer na foto inteira, dentro da alteração
permitida.

**Limites de segurança** para a etapa de IA:

- **Manter o original fora dos danos pintados**: o resultado é montado a partir do original e dos pontos
  reparados.
- **Recusar resultados cujos rostos mudaram**: os rostos do resultado são comparados com os da foto.
- **Alteração permitida** (1–30 %, padrão 6 %): o quanto a estrutura da foto pode mudar.
- **Regras para a IA**: regras fixas que são sempre enviadas (só remover danos; manter composição, cada pessoa, rosto,
  expressão, pose e cabelo, roupas, objetos e escritos; não adicionar, remover nem inventar nada) e as suas **regras
  próprias**, por ex. *Manter o número da casa*. As regras próprias valem para todas as restaurações.

Um reparo que viola um limite de segurança é recusado, com o motivo.

**Predefinições** ajustam etapas, limites de segurança e a nota para os tipos comuns de fotos antigas: *Preto e branco,
danificada*, *Preto e branco para cores*, *Dominante de cor (vermelha ou amarela)*, *Foto colorida desbotada*, *Só
colorir* e *Danos graves (vincos, furos)*. Abaixo do campo da nota, **Salvar como predefinição** guarda as etapas, os
limites de segurança e a nota atuais com um nome escolhido por você; as predefinições próprias aparecem depois das
embutidas e são apagadas com o **×** delas.

A **nota** é um campo de texto de três linhas (pode ser aumentado pelo canto inferior direito) para o que a foto
mostra, por ex. *uma foto de casamento dos anos 1950*; ela ajuda a IA.

### Digitalizações: fotos de um scanner de mesa

![Digitalizações](../screenshots/pt-BR/scans.jpg)

**Digitalizações** (no menu *Digitalizar*, abaixo de Restaurar) recorta as fotos de digitalizações de scanner de mesa: o branco da
tampa do scanner em volta some, cada foto é endireitada e várias fotos numa digitalização viram um arquivo cada.
Arraste digitalizações PNG ou JPEG para a página ou escolha arquivos ou uma pasta inteira com **Carregar digitalizações
…**; as fotos são encontradas na hora, sem IA (cerca de um segundo para uma digitalização A4 a 600 dpi).

Cada foto recebe uma moldura numerada. Arraste a moldura para movê-la, os cantos e bordas para mudar o tamanho e a alça
redonda acima para endireitá-la à mão. **↻** gira 90° no sentido horário uma foto que estava de lado ou de cabeça para
baixo; a seta no meio indica qual lado fica em cima. **×** remove uma moldura e com **Nova moldura** você desenha uma
sobre uma foto que não foi encontrada (pode acontecer com uma foto clara numa tampa branca). A borda branca de papel das
cópias antigas é recortada junto com a tampa. Uma foto dividida em duas molduras (uma faixa clara a atravessa): remova as duas e desenhe
uma; duas fotos a menos de um milímetro: desenhe uma moldura para cada.

**Imagens e documentos fotografados.** Um quadro na parede, um cartaz, uma página sobre a mesa: **Fotografado …** (ao lado de **Carregar digitalizações …**), ou uma foto JPEG, PNG ou HEIC/HEIF de um celular arrastada para a página, não é lida como digitalização de scanner de mesa mas como imagem fotografada. O VulKara procura a página como um quadrilátero e a recorta como um retângulo reto em um só passo. O quadro tem **quatro cantos que você arrasta um a um**, e no app você troca um quadro entre *retângulo* e *quadrilátero*. A **Proporção** define a forma do resultado: *Como encontrado* (estimada a partir do próprio quadrilátero), *A4*, *A5*, *Carta*, *10 × 15* ou *Quadrado*. Dica: se a foto foi inclinada exatamente da frente para trás, a estimativa é incerta; escolha então um formato de papel. A página precisa se destacar do fundo e ocupar pelo menos cerca de um quinto da foto; se não for encontrada, ajuste o quadro manualmente.

![Digitalizações: uma imagem fotografada](../screenshots/pt-BR/scans_photographed.jpg)

**Exportar tudo** salva cada foto como PNG com o nome da sua digitalização, por exemplo *Álbum 3 – Foto 1.png*, na pasta
de exportação (Ajustes → Pastas → *Pasta de exportação*, por padrão `~/VulKara/scans`; Revelar usa a mesma pasta). Os números seguem o lugar
das fotos na digitalização, linha por linha de cima para baixo. Uma digitalização de 16 bits dá fotos de 16 bits; DPI e
perfil de cor são mantidos. Um arquivo existente nunca é sobrescrito: o novo recebe (2), (3) …

**Restaurar no Restore** envia todas as fotos exportadas ao Restaurar como lote, com **Também na pasta de exportação**
ligado: cada foto restaurada é copiada para lá como *… – restaurada.png*, ao lado da foto recortada, que fica como
está. Fotos restauradas têm 8 bits por cor.

### Revelar: fotos RAW e HEIC

![Revelar](../screenshots/pt-BR/develop.jpg)

**Revelar** (no menu, abaixo de Digitalizações) revela fotos RAW (DNG, NEF/NRW, CR2/CR3, ARW/SRF/SR2, RAF, RW2, ORF,
PEF, SRW, 3FR, IIQ, ERF, MOS, X3F) e as fotos HEIC/HEIF de celulares, sem tocar nos originais: os ajustes de cada foto
ficam na pasta de dados do VulKara, ao lado das suas fotos nada é gravado. Usa o Core Image da Apple no Mac, então não
há modelo nem nada para baixar. Quais câmeras funcionam depende da versão do macOS (o macOS 27.2 conhece 917 modelos de
câmera); uma câmera que o macOS não conhece é indicada claramente. A página existe só no app, não na interface web
remota.

Arraste fotos para a página ou escolha arquivos ou uma pasta inteira com **Carregar fotos …** (depois **Adicionar
fotos**). Escolha uma foto da lista e mude-a com os controles; a prévia acompanha em uma fração de segundo.

**Pastas e teclas.** Uma pasta arrastada ou escolhida entrega as suas fotos, ordenadas pelo nome com números
(IMG_2 antes de IMG_10), não as das subpastas; uma sem fotos avisa.
O VulKara recebe acesso só aos arquivos das fotos, nunca à pasta. Com a lista em foco, **↑** e **↓** escolhem a foto
anterior ou a seguinte (**Home** e **End** a primeira e a última), **Delete** tira a escolhida da lista (nunca do disco;
**Desfazer** no aviso a devolve ao seu lugar, com a marca e os ajustes) e a **barra de espaço** a marca ou desmarca; enquanto você digita num campo, como o nome de uma predefinição, as setas
ficam com o campo. Uma moldura de corte em que você clicou move-se com as setas 1 % da foto (com **⌥** 0,2 %); com **⇧**
as setas mudam o tamanho dela, também com uma proporção fixa.

**A lista de fotos.** Cada linha tem três controles lado a lado, todos com o nome do arquivo: a própria foto (abre-a), uma caixa para marcá-la e um botão para tirá-la da lista; a lista não é um listbox, então o VoiceOver e outros leitores de tela chegam a cada controle com **Tab** e leem o nome. As teclas acima funcionam como antes.

- **Auto** deixa o macOS sugerir valores; eles viram valores normais dos controles, que você pode mudar.
  **Redefinir** volta aos valores da câmera, incluindo corte e giro.
- **Luz**: *Exposição*, *Contraste*, *Realces*, *Sombras* e *Recuperar realces* (precisa do macOS 26 ou mais novo e de
  uma câmera que ofereça isso).
- **Cor**: *Temperatura*, *Matiz*, *Vibração*, *Saturação*.
- **Ruído e nitidez**: *Ruído (luminância)*, *Ruído (cor)*, *Nitidez*, *Detalhe* e *Moiré*, onde a câmera os oferece.
  **Lente**: *Correção da lente*, só onde a foto permite.
- **Cortar e girar**: uma proporção (ou *Livre*), um quarto de giro no sentido horário e *Endireitar*; a parte mais
  escura é cortada.
- **Zoom**: ⌘ + rolagem, pinça, **⌘+** / **⌘−** / **⌘0** sobre a pré-visualização ou os pequenos controles no canto
  inferior direito aproximam até 800 %; a rolagem, arrastar com o mouse (exceto ao cortar), arrastar com Espaço pressionado ou o
  botão do meio do mouse a movem.
  O quadro de corte continua utilizável com a imagem aproximada. Quando a visualização fica parada por um momento, o
  VulKara decodifica de novo a parte que você vê com nitidez total (a pré-visualização normal tem no máximo 2000
  pixels); mover, dar zoom ou mudar um controle mostra a pré-visualização normal até ela ficar parada de novo.

![Revelar, aproximado](../screenshots/pt-BR/develop_zoom.jpg)

- **Antes / depois** compara a foto com a versão da câmera.
- **Predefinições** guardam os controles com um nome (salvar, aplicar, excluir), nunca o corte nem o giro.
- **Outras fotos**: **Aplicar a todas** copia os ajustes desta foto para as outras (ou para as marcadas); corte e giro
  só vão junto com a caixa **com corte e giro**.

**Exportar** salva as fotos como JPEG (sRGB, qualidade 92) ou TIFF 16 bits (Display P3) na pasta de exportação (Ajustes
→ Pastas → *Pasta de exportação*, a mesma que Digitalizações usa). Um arquivo existente nunca é sobrescrito: o novo
recebe (2), (3) … Todas as informações da câmera, inclusive a localização GPS, ficam nas fotos exportadas. Enquanto imagens estão sendo geradas, a exportação espera (*Esperando as
imagens terminarem …*) e depois começa; **Parar** a encerra. Uma foto cujo arquivo foi movido ou renomeado, ou cujo disco não está
conectado, é informada na hora como *não encontrada*.

Se algumas fotos não puderem ser exportadas (arquivo danificado, pasta cheia ou protegida), as outras são salvas mesmo
assim; a página mostra *n salvas, m com falha* com uma lista dos arquivos e dos motivos e a mantém até a próxima
exportação. **Continuar no Restore** e **Continuar no Enhance** perguntam então se devem seguir só com as salvas.
Depois de **Parar**, a página informa *n salvas, m não exportadas* e lista as fotos não exportadas; parar não conta
como falha, e os dois botões também perguntam antes.

**Continuar no Restore** e **Continuar no Enhance** exportam primeiro e abrem exatamente esses arquivos lá como lote. O
Restore também grava seus resultados na pasta de exportação (como Digitalizações); os resultados do Enhance vão para o
histórico como de costume.

Num Mac mini M4 de 16 GB, a primeira prévia de uma foto de 24 megapixels leva cerca de 0,3 s, cada mudança seguinte uma
fração disso, e seis fotos de 24 a 61 megapixels são exportadas em 2,0 s como JPEG ou 3,5 s como TIFF de 16 bits
([Medições](../MEASUREMENTS.md)).

## 11. Editor de pose

![Editor de pose](../screenshots/pt-BR/pose.jpg)

Monta esqueletos de pose (OpenPose: corpo, mãos e rosto) para o controle *Pose* em Texto para imagem.

- **Arraste** um ponto para movê-lo. **⇧ + arrastar** move a pessoa inteira, ou só a mão ou o rosto que foi pego. Mover
  um pulso move a mão dele; mover o nariz move o rosto.
- **Clique duas vezes** num ponto para ocultá-lo, por exemplo para uma mão atrás das costas. Pontos ocultos aparecem
  tracejados, e outro clique duplo os mostra de novo.
- **Pessoas**: Pessoa 1…n. **Predefinição** oferece poses de corpo inteiro (Em pé, Pose em T, Braços para cima,
  Andando, Correndo, Sentado, Modelo, Passarela, Virando, Inclinado, Pensativo, Ajoelhado, De quatro, Deitado,
  Reclinado) e retratos (sorrindo, mão no queixo, mãos no rosto, acenando, sinal de paz …). **Adicionar** adiciona uma
  pessoa com a predefinição, **Aplicar** dá a predefinição à pessoa selecionada, **Espelhar** a espelha, **Remover** a
  apaga.
- **Mãos**: Aberta, Relaxada, Punho, Apontando, Paz, Polegar para cima, OK, Plana, fechada, Indicador na bochecha,
  Levemente dobrada.
- **Rosto**: Neutro, Sorriso, Boca aberta, Surpreso, Triste, Olhos fechados.
- **Girar e tamanho**: ±15° e ×1,1 / ÷1,1, para a pessoa ou a parte selecionada.
- **De uma foto**: detecta as pessoas numa foto. Isso precisa do runtime Diffusers. *Mostrar a foto* coloca a foto
  sob os esqueletos.
- **Usar em Texto para imagem** envia o esqueleto como imagem de controle de pose, junto com o tamanho. **Salvar PNG**
  o salva como arquivo.

As poses funcionam com SD 1.5 (só o corpo), SDXL e FLUX.1. Remova o rosto de uma pessoa cujo rosto ficará coberto.

## 12. Ilusão

![Ilusão](../screenshots/pt-BR/illusion.jpg)

Esconde um padrão ou uma palavra numa imagem, que aparece quando você aperta os olhos ou olha de longe.

- **Padrão oculto**: Espiral, Anéis, Xadrez, Listras, Texto (até 24 letras) ou Imagem própria (uma imagem em preto e
  branco, código QR ou logotipo). Partes claras do padrão ficam claras na imagem, e partes escuras, escuras.
  **Densidade** (2–24), **Desfoque** (0–12) e **Inverter** dão forma ao padrão.
- **Intensidade do padrão** (0,5–2): cerca de 0,8 é discreto, 1,2 nítido e 1,6 dominante.
- Precisa de um modelo SDXL ou SD 1.5. O modelo de padrão (5 GB para SDXL) é baixado no primeiro uso.

## 13. LoRAs

![LoRAs](../screenshots/pt-BR/lora.jpg)

Uma LoRA é um pequeno complemento (geralmente 20–400 MB) que ensina a um modelo um estilo, um personagem ou um objeto.
A página LoRA mostra todas as LoRAs instaladas, ordenadas por família (SD 1.x, SDXL, SD 3.5, FLUX.1, Chroma, FLUX.2, FLUX 3, Krea 2 …).
Você pode filtrá-las por família e buscar nos nomes, palavras-gatilho e categorias.

**O painel de uma LoRA:**

- **Nome**: o lápis dá à LoRA um nome próprio no app, veja [Nomes no app](#nomes-no-app).
- **Palavras-gatilho**: palavras que ativam a LoRA no prompt. O painel mostra de onde elas vêm (*do Civitai*, *dos
  dados de treinamento*, *editada por você*). Clique numa palavra para copiá-la; **×** a remove e **+ adicionar**
  adiciona uma.
- **Categoria**: seu próprio agrupamento, usado pela busca.
- **Da página dela**: o que os criadores da LoRA escreveram no Civitai ou no Hugging Face: descrição, tags, notas da
  versão, licença e uso comercial. É lido uma vez, guardado em cache e pode ser atualizado com o botão de seta.
- **Uma versão mais nova**: para uma LoRA do Civitai, a página avisa quando há versões mais novas para a mesma base (consulta o Civitai uma vez por sessão); **Instalar** coloca uma ao lado da LoRA, com a versão no nome.
- **Ajustes recomendados**: intensidade, passos, guidance, sampler e clip skip, conforme informados pelos criadores ou
  deduzidos das imagens de exemplo deles.
- **Prompts dos criadores**: prompts de exemplo. **Experimentar** os abre na comparação de intensidades.
- **Como usar**: um guia curto para obter bons resultados com esta LoRA.
- **Dados de treinamento**: com o que a LoRA foi treinada (resolução, imagens, épocas, passos, taxa de aprendizado) e
  as tags usadas com mais frequência. Clique numa tag para adicioná-la como palavra-gatilho.

### Comparar intensidades

![Comparar intensidades](../screenshots/pt-BR/lora_compare.jpg)

**Comparar intensidades** (a aba no topo, ou o botão no painel de uma LoRA) gera a mesma imagem com a mesma seed em
várias intensidades da LoRA, por exemplo `0, 0.5, 1` (0 = sem a LoRA, até 8 valores entre −2 e 3). Uma **segunda
LoRA** da mesma família pode ser comparada ao mesmo tempo. **Modelo** oferece os modelos instalados compatíveis com a
LoRA; passos, guidance e tamanho são os do próprio modelo. **Inserir no prompt** adiciona as palavras-gatilho, e uma
seed vazia significa uma seed aleatória para toda a comparação. Assim se vê rapidamente qual deve ser a intensidade de
uma LoRA.

Para usar uma LoRA, adicione-a na seção **LoRAs** de uma página de geração e coloque a palavra-gatilho dela no prompt.

### A que modelo uma LoRA pertence

Uma LoRA só funciona com o tipo de modelo para o qual foi treinada. O VulKara descobre isso quando uma LoRA é
importada:

1. pela **estrutura**, os nomes e tamanhos das camadas;
2. quando as camadas deixam mais de uma opção, ou não dizem nada, pelos **metadados** (o que a ferramenta de
   treinamento gravou no arquivo);
3. depois pela **origem**: o modelo base que o Civitai indica, ou o `base_model` de um repositório do Hugging Face.

Uma LoRA sobre a qual nada disso informa é recusada com uma mensagem; ela nunca é classificada como SDXL por via das
dúvidas. Quando uma família tem modelos de tamanhos diferentes, a sub-base também é registrada: LoRAs de FLUX.2 [klein]
4B, [klein] 9B e FLUX.2 [dev] são mantidas separadas (as camadas têm outros tamanhos), assim como Wan 5B e 14B. As
páginas de geração só oferecem LoRAs compatíveis com o modelo escolhido.

Quando uma LoRA é carregada, o motor também conta quantas das camadas dela encontraram seu lugar no modelo. Abaixo de
90 %, a tarefa para com uma mensagem clara (*The LoRA … does not fit this … model: only 62 % of its layers (…) found
their place*) em vez de gerar uma imagem com a LoRA aplicada pela metade.

**Quais arquivos de LoRA carregam**: arquivos LoRA, LoCon e DoRA nos formatos dos treinadores comuns: kohya /
OneTrainer, ai-toolkit, diffusers / SimpleTuner e arquivos salvos pelo ComfyUI. Arquivos com nomes que o runtime não lê
por conta própria são convertidos ao carregar: LoRAs de FLUX.1 e Chroma com os nomes de bloco originais do ComfyUI,
dumps do peft, LoRAs de SDXL do ai-toolkit (`lora_transformer_`), arquivos com estilos de nome misturados, LoRAs de
Qwen-Image 2.1 do ai-toolkit (a camada MLP fundida é dividida em duas) e LoRAs de Z-Image com os nomes do ComfyUI ou do
kohya (a camada de atenção fundida é dividida em três; também com o runtime MLX, que igualmente recusa uma LoRA de Z-Image abaixo de 90 %). Arquivos LyCORIS **LoKr** e **LoHa** ainda não são suportados com o runtime Diffusers: uma LoRA
assim para a tarefa com *LoKr/LoHa LoRAs are not supported yet*.

LoRAs de famílias que o app ainda não consegue executar (por exemplo HiDream, Lumina 2, HunyuanVideo) aparecem nesta
página e na página Modelos sob a família delas, mas nenhuma página de geração as oferece.

Uma vez, na primeira inicialização de uma versão com detecção melhor, o VulKara verifica de novo todas as LoRAs e
modelos instalados (isso precisa do runtime Diffusers e, sem ele, espera por ele). Uma LoRA classificada na família
errada ou sem a sub-base, um checkpoint Chroma classificado como FLUX.1, ou uma LoRA de Z-Image cujo rótulo ainda diz
que nenhum modelo pode usá-la, é corrigida; cada manifesto alterado é guardado ao lado dele como
`lora.json.bak` ou `model.json.bak`. As alterações são listadas no registro.

### Incorporar LoRAs num novo modelo

**Incorporar num novo modelo …** (na página LoRA, na visão geral de uma LoRA e ao lado de *Comparar intensidades*, e
na página Treinamento quando uma LoRA está pronta) cria um modelo próprio a partir de um modelo base e uma ou mais
LoRAs com sua intensidade. O novo modelo não precisa mais de LoRA, funciona como qualquer outro modelo e aparece em
Modelos com as palavras-gatilho das LoRAs; quando é usado, essas palavras são colocadas no prompt como as LoRAs teriam
feito. O cartão dele mostra a base e as LoRAs com que foi feito. A base fica como está.

- O novo modelo é tão grande quanto a base (SD 1.5 cerca de 2 GB, SDXL cerca de 7 GB). Partes não alteradas de uma
  base diffusers (os codificadores de texto, quando nenhuma LoRA os altera) são vinculadas em vez de copiadas, onde o
  disco permite.
- A incorporação precisa de cerca do tamanho da base em memória livre; o modelo carregado é descarregado para isso, e a
  fila precisa estar vazia. Num Mac com 16 GB, SD 1.5 e SDXL cabem; FLUX.2 [klein] 4B (cerca de 10 GB) só com pouca
  coisa aberta. Um modelo que não cabe é recusado antes de qualquer carregamento, com a memória de que precisa.
- Modelos comprimidos (arquivos GGUF, FP8, NF4, Q4/Q8) não aceitam uma LoRA incorporada, nem os modelos do ComfyUI: a
  lista os mostra esmaecidos, com o motivo. Importe antes a base sem quantizar.
- Num M2, incorporar uma LoRA num SD 1.5 levou 12 s; o modelo resultante gera as mesmas imagens que a base com a LoRA
  (diferença média de 3,5 em 255, arredondamento em 16 bits).

**Exportar como um único arquivo**: o ícone de arquivo no cartão de um modelo incorporado (e de qualquer modelo SD 1.x
ou SDXL no formato de pasta) o grava como um único checkpoint `.safetensors` no formato original, onde você escolher.
Outros apps (ComfyUI, Automatic1111, Forge) o carregam como qualquer checkpoint baixado. A fila precisa estar vazia; um
modelo SDXL precisa de cerca de 7 GB de memória e de disco para isso.

## 14. Treinamento

![Treinamento](../screenshots/pt-BR/training.jpg)

Ensina a um modelo uma pessoa, um objeto ou um estilo a partir das suas imagens e produz uma nova LoRA.

1. Dê um **Nome** à LoRA. Uma **palavra-gatilho** é criada a partir do nome (por exemplo `paper_cranes_zqx`); você pode
   alterá-la.
2. **Modelo base do treinamento**: SDXL (runtime Diffusers), FLUX.2 [klein], Krea 2, Z-Image ou ERNIE-Image (runtime MLX).
3. **Imagens**: 10–30 boas imagens bastam. Use **Adicionar imagens** ou **Adicionar uma pasta**. Com uma pasta,
   arquivos `.txt` com o mesmo nome de uma imagem são usados como legenda dela. Toda legenda começa com a
   palavra-gatilho. Descreva nas legendas o que *não* deve ser aprendido, como fundo ou roupas.
4. **Predefinição**: *Teste rápido* (100 passos), *Padrão* (500), *Completo* (1200). Você também pode definir passos
   (10–5000), resolução (512/768/1024), rank (8/16/32) e taxa de aprendizado.
5. **Iniciar o treinamento**. Primeiro, cada imagem passa pelo filtro de conteúdo, como os resultados (*Verificando as
   imagens*; com Permitir nudez desativado, nenhuma nudez); suas imagens são só examinadas, nunca alteradas ou
   removidas. Se uma não passar, o treinamento não começa e o painel indica as imagens a retirar. As legendas e a
   palavra-gatilho são verificadas como um prompt. Depois, o painel mostra a fase, o passo, a curva de perda e o tempo
   restante. O Mac fica acordado, e a geração é pausada durante o treinamento.

Quando termina, **Comparar intensidades** abre a nova LoRA na comparação. Tempos aproximados num M2: SDXL cerca de
2,5 s por passo a 768 px, FLUX.2 [klein] 4B cerca de 15 s, 9B cerca de 30 s, Krea 2 cerca de 45 s; no Mac mini M4 com 16 GB, Z-Image Turbo cerca de 17 s e o ERNIE-Image Turbo cerca de 21 s a 512 px.

**Z-Image**: o Z-Image Turbo e o Z-Image (Base) também podem ser treinados. Para o Turbo, um adaptador auxiliar
(`zimage_turbo_training_adapter` do ostris, Apache-2.0, 0,3 GB) é baixado uma vez para a pasta de arquivos auxiliares e
verificado; ele mantém os poucos passos do Turbo durante o treinamento. É feito para treinos curtos (uma pessoa, um
objeto, um estilo); treinos muito longos ainda podem fazer o Turbo perdê-los, por isso acima de *Padrão* o aviso vira
um **!**. Num Mac com 16 GB o modelo base é treinado em 4 bits (cerca de 10 GB, sem swap), a partir de 24 GB em 8 bits.
**ERNIE-Image** (Turbo e Base) treina sem adaptador auxiliar, também em 4 bits com 16 GB (cerca de 11 GB) e em
8 bits a partir de 24 GB.

![Treinamento com Z-Image Turbo](../screenshots/pt-BR/training_zimage.jpg)

## 15. Modelos

**Recomendados** começa pelo Mac em que roda (por exemplo *MacBook Pro (13-inch, M2, 2022) · 24 GB*); um modelo que
só cabe com streaming do SSD mostra *streaming do SSD* com um **!**.

A página Modelos tem cinco abas: **Instalados**, **Recomendados**, **Adicionar**, **Radar** e **Atualizações**. Downloads e importações rodam um
após o outro e aparecem no topo da página com o progresso. Modelos e LoRAs só são instalados enquanto o disco dos
modelos tiver pelo menos 50 GB livres; com menos, a importação é recusada e informa quanto está livre (os buscadores
marcam esses cartões e não os instalam). Um download que não recebe dados por 3 minutos é interrompido e tentado mais
uma vez; se travar de novo, a importação termina com um aviso para verificar a conexão com a internet (os arquivos já
completos são mantidos). Um download lento continua enquanto chegarem dados.

### Instalados

![Modelos instalados](../screenshots/pt-BR/models.jpg)

#### Modelos auxiliares

![Modelos auxiliares](../screenshots/pt-BR/models_helpers.jpg)

**Auxiliares** (ou *Todos*, abaixo dos modelos e LoRAs) mostra os modelos pequenos que as ferramentas do app usam, numa
cor própria, cada um com uma imagem do que faz: o **filtro de conteúdo** (nudez e estimativa de idade), **Restaurar**
(o LaMa preenche danos, o DDColor colore), **detecção de pose e profundidade** (DWPose, Depth Anything), os
**ControlNets** de cada família de modelos, o **Real-ESRGAN** para Ampliar e as **ferramentas de foto** de Melhorar. A
contagem diz quantos deles estão neste Mac.

- Cada um é baixado de qualquer forma quando for necessário pela primeira vez; **Baixar** o busca antes (útil antes de
  ficar offline).
- **Mover para a Lixeira** libera o espaço dele; ele volta na próxima vez que for necessário. O filtro de conteúdo é
  *Obrigatório*: ele verifica cada resultado e não pode ser removido.
- Cada auxiliar é baixado numa versão fixa e verificada (commit e SHA-256), nunca numa mais nova sem verificação; um
  que já tinha sido baixado antes é verificado uma vez.

**Instalados** lista tudo o que está neste Mac, agrupado por tipo: **Modelos de imagem**, **Modelos de vídeo** e
**LoRAs**, cada grupo com sua cor e sua contagem. *Todos / Modelos / LoRAs* e a busca restringem a lista. O cartão de
um modelo mostra a arquitetura e a memória de que ele precisa, *precisa de cerca de … GB de RAM (calculado)*: o (i) ao
lado explica que ela é calculada a partir do modelo com a sua compressão, mais uma reserva para o macOS e outros apps; o de uma LoRA, a família (e a sub-base) a que ela se
destina e as palavras-gatilho; e uma tag *ComfyUI* ou *Vídeo* quando se aplica. Os botões de um cartão:

- <img src="../icons/layers.svg" width="14" height="14" alt="LoRAs"> (só modelos): LoRAs para este modelo no Civitai ou no Hugging Face, veja [LoRAs para um modelo](#loras-para-um-modelo).
- a seta abre a página de origem no Hugging Face ou no Civitai;
- o lápis dá a ele um nome próprio no app, veja [Nomes no app](#nomes-no-app);
- **Mostrar no Finder** mostra a pasta dele, e **Mover para a Lixeira** o remove (ele pode ser recuperado da Lixeira).
  Um modelo adicionado como pasta no local só é desvinculado; os arquivos ficam onde estão.

### Modelos copiados de outro Mac

Uma importação decide pelo Mac em que roda: o plano de memória, se um arquivo FP8 é armazenado como GGUF de 8 bits, as
cópias comprimidas guardadas para depois. Uma pasta de modelo copiada de outro Mac (por exemplo, importada num Mac com
24 GB e copiada para um com 16 GB) não foi importada aqui, então não roda aqui: o cartão dela diz *Importado em outro
Mac* com um **!** que informa qual Mac (pela memória), e uma tarefa, uma incorporação ou um treinamento com ele é
recusado com o mesmo conselho. Dois botões no cartão:

- **Importar de novo** move a cópia para a Lixeira e importa o modelo de novo neste Mac a partir de onde veio, com o
  mesmo nome: o arquivo neste Mac (se ainda estiver no mesmo lugar), o repositório do Hugging Face ou a página do
  Civitai. Ele é verificado primeiro; um modelo que não pode ser importado aqui (grande demais para este Mac) fica como
  está.
- **Remover** o move para a Lixeira.

Sem o arquivo original (um arquivo que não está neste Mac, um modelo incorporado), só existe **Remover**: remova-o e
importe o modelo a partir do arquivo em **Adicionar**. Cada importação registra em `model.json` o Mac em que foi feita
(`imported_on`: um ID derivado do Mac, não o número de série nem o UUID, e a memória dele); importações mais antigas
são identificadas pela memória para a qual o plano foi feito.

**Modelos incompletos.** Um modelo cuja pasta não tem arquivos de pesos (uma importação cancelada ou arquivos apagados) leva no cartão *Incompleto – importar de novo ou remover* com um **!** que dá o motivo; uma tarefa, um embutir ou um treinamento com ele é recusado com uma frase clara em vez de um erro do motor. **Importar de novo** e **Remover** funcionam como descrito acima; sem origem conhecida só há **Remover**. Um modelo cujos arquivos estão num disco não conectado não é marcado.

**Memória no limite.** O Qwen-Image 2.1 (Diffusers) num Mac de 16 GB leva a etiqueta *Memória no limite*: o plano de memória inclui o pico ao ler um prompt novo (medido cerca de 12,3 GB, [Medições](../MEASUREMENTS.md) 7do), um pouco mais do que o plano deixa livre. O **!** explica, inclusive a conversão única para 8 bits na primeira execução, que usa o swap. Com 24 GB a etiqueta é calculada, não medida. Modelos importados antes a recebem pela verificação única da biblioteca na primeira execução desta versão.

### Famílias de modelos

| Família | Runtime | Observações | Modelo / imagens para uso comercial |
| --- | --- | --- | --- |
| Stable Diffusion 1.5, 2.x | Diffusers | também checkpoints de inpainting | sim / sim (Open RAIL, restrições de uso) |
| SDXL, incl. Turbo, Pony, Illustrious, NoobAI | Diffusers | LoRAs de Pony, Illustrious e NoobAI são diferenciadas das de SDXL comum; também checkpoints de inpainting (9 canais); um arquivo de checkpoint vira uma pasta do Diffusers uma vez (na importação; um importado antes, ao ser carregado pela primeira vez), que ao carregar precisa de menos swap com 16 GB | sim / sim (Open RAIL++) |
| Stable Diffusion 3.5 Medium / Large | Diffusers | | com condições (receita abaixo de USD 1 milhão) |
| FLUX.1 [schnell] / [dev] | Diffusers ou MLX | também arquivos GGUF | schnell sim / sim; dev não / sim |
| Chroma (Chroma1-HD, -Base, -Flash, fine-tunes) | Diffusers | guidance real com prompt negativo (duas passagens por passo, por isso mais lento que o FLUX.1; o Chroma1-Flash precisa de 12 passos e nenhuma guidance – cerca de 7 minutos por imagem a 1024 px num M2 com 24 GB, em vez de cerca de 52); calculado em float16 no M1/M2, cerca de 40 % mais rápido que bfloat16; safetensors e GGUF; arquivos únicos usam o T5 e o VAE do FLUX.1 | sim / sim (Apache 2.0) |
| FLUX.2 [klein] 4B / 9B, FLUX.2 [dev] | Diffusers; [klein] também MLX; [klein] 4B também como pacote MLX pronto em 4 bits (texto para imagem) | imagem para imagem usa a imagem como referência; LoRAs separadas por tamanho | 4B sim / sim; 9B e [dev] não / sim |
| Qwen-Image (e a atualização 2512) | Diffusers | arquivos GGUF ou o repositório; guidance real | sim / sim (Apache 2.0) |
| Qwen-Image 2.1 | Diffusers (diffusers 0.41, Ajustes → Runtimes → Atualizar); uma importação própria também MLX a partir de 36 GB (texto para imagem; calculado, não medido) | arquivos GGUF ou o repositório; gera e edita | não / não (Qwen Research License) |
| Z-Image (Z-Image-Turbo, Z-Image Base, fine-tunes) | Diffusers; o repositório também MLX (texto para imagem); Z-Image Turbo também como pacote MLX pronto em 4 bits (texto para imagem) | Turbo: 9 passos sem guidance; Base: cerca de 30 passos com guidance 3–5 e prompt negativo (o nome ou o modelo base do Civitai indica qual; guidance até 1 fica desativada); safetensors (também FP8) e GGUF, arquivos únicos recebem o codificador de texto Qwen3 e o VAE do repositório Turbo ou Base; imagem para imagem e inpainting com Diffusers. Testado num M2 com 24 GB: Turbo cerca de 5½ minutos por imagem a 1024 px com MLX (8 bits), 6½ com Diffusers; Base cerca de 33 minutos com 30 passos e guidance (MLX); LoRAs com nomes do kohya e do ComfyUI nos dois runtimes | sim / sim (Apache 2.0) |
| Krea 2 | MLX | | com condições (receita abaixo de USD 1 milhão, filtro de conteúdo obrigatório) |
| FLUX 3 Image Klein (destilado, Base) | MLX (flux3-mlx) | o repositório da Black Forest Labs (18,9 GB de download, cerca de 19 GB de RAM) ou os repositórios MLX da VisualInference em 6 bits (8,4 GB, roda em Macs de 16 GB) e 8 bits (9,6 GB); destilado: 16 passos sem guidance, Base: 50 passos com guidance 3,5; imagem para imagem usa a imagem como referência; LoRAs nos nomes da Black Forest Labs, diffusers e kohya; cerca de 6 minutos por imagem em 1024 px num M2 com 24 GB | não / com condições (receita abaixo de USD 5 milhões, filtro de conteúdo e indicação de IA) |
| Ideogram 4 | MLX | recusa nudez por conta própria | não / não |
| Anima | ComfyUI | | não / sim |
| Lumina 2 (NetaYume, Neta Lumina) | ComfyUI | o prompt de sistema que o modelo espera é colocado sozinho antes do prompt (os fine-tunes de anime usam o seu próprio); cerca de 30 s por passo a 1024 px num M2 com 24 GB | sim / sim (Apache 2.0) |
| ERNIE-Image (Turbo, SFT) | MLX | forte em texto nas imagens, pôsteres e quadrinhos; Turbo 8 passos sem guidance, cerca de 6 minutos por imagem a 1024 px (4 bits) num M2 com 24 GB; seu próprio aprimorador de prompt sob demanda (opção Aprimorador de prompt ao lado de Gerar, 7,7 GB baixados uma vez); texto para imagem | sim / sim (Apache 2.0) |
| Fibo 2.0 Edit Turbo (também Dev) | ComfyUI; MLX (8 bits) | o modelo de 8B da Bria AI; o Qwen3-VL 4B lê o prompt e a imagem (8 bits, na CPU), o transformer em 8 bits, calculado em float16; edita uma imagem seguindo uma instrução (Imagem para imagem), só dentro de uma máscara (Inpainting, AI Canvas) e pinta imagens novas, 4 passos sem guidance (Dev: 50 passos, guidance 5, duas passagens por passo: cerca de uma hora por imagem nova e duas por edição): cerca de 6 minutos por edição e 3 por imagem nova a 1024 px em um M2 com 24 GB; uma edição precisa de cerca de 14,5 GB, então não é para Macs com 16 GB; lá roda a versão MLX (arquivos de 8 bits da mflux-community: cerca de 11 GB, o codificador de texto só para o prompt, cerca de 7 minutos por edição); até quatro imagens juntas (Mais imagens), LoRAs no formato do diffusers ou do ComfyUI (cada runtime recebe o seu, convertido uma vez) | não / não (CC BY-NC 4.0) |
| MOSS-Image (também a versão de 8 passos com DMD) | ComfyUI | texto nas imagens (inglês e chinês), pôsteres e layouts; o Qwen 3.5 9B lê o prompt (4 bits, na CPU), o transformer em 8 bits, calculado em float16 (tamanhos até 2048 px); as configurações do fabricante: 50 passos, guidance 3, camada 22 omitida no ramo negativo, cerca de 48 s por passo a 1024 px num M2 com 24 GB (40 minutos por imagem); a versão de 8 passos sem guidance cerca de 4½ minutos; no máximo 8,4 GB em 16 GB; texto para imagem, imagem para imagem e LoRAs; layouts como JSON (capítulo 3) | sim / sim (Apache 2.0) |
| Ming-Image 0.2 Design | ComfyUI | o modelo 6B da inclusionAI para design, pôsteres e texto em imagens; o Ling-mini-2.0 lê o prompt (W4A8, 12,8 GB), a parte de imagem em 8 bits (os arquivos da Comfy-Org; uma parte de imagem que você mesmo importa, também GGUF, recebe o mesmo codificador de texto e VAE); os ajustes do fabricante: 12 passos, guidance 1, Euler; 1024 px com 16 e 24 GB, 2048 px a partir de 32 GB; cerca de 21,5 s por passo a 1024 px num Mac mini M4 com 16 GB (cerca de 7 minutos por imagem), onde o codificador de texto pode usar o swap; texto para imagem e imagem para imagem, sem LoRAs | sim / sim (MIT) |
| AuraFlow, Pony V7 | ComfyUI; o repositório Diffusers | no ComfyUI o transformer como GGUF (Q8_0 / Q4_0 do Pony); os prompts são completados até 768 tokens como no workflow do Pony; cerca de 50 s por passo a 1024 px num M2 com 24 GB; os repositórios (fal/AuraFlow-v0.3, purplesmartai/pony-v7-base) no Diffusers, lá em 8 bits com 16 GB; os LoRAs para ComfyUI funcionam nos dois | com condições (Pony License) |
| Wan 2.2 5B / 14B (vídeo) | ComfyUI | a partir de uma imagem inicial | sim / sim (Apache 2.0) |
| LTX-2.3 (vídeo com som) | MLX (ltx-2-mlx) | os arquivos MLX de 4 bits de dgrauet (20,5 GB) e o Gemma 3 12B como modelo auxiliar (8,1 GB); a partir do prompt ou de uma imagem inicial, 1–5 s a 24 fps, destilado para 8 + 3 passos; cerca de 5 minutos para 2 s e 10 para 5 s em 896 × 512 num Mac mini M4 com 16 GB, no máximo 9,6 GB | com condições (menos de US$ 10 milhões de receita) |
| LTX-2.5 (vídeo com som) | MLX (ltx-2-mlx) | o pacote MLX de 4 bits de dgrauet (30,2 GB, acesso restrito: aceitar a licença no Hugging Face, token de acesso), com o codificador de texto Gemma 4 dentro; a partir do prompt ou de uma imagem inicial, 1–20 s ou Automática, 24 ou 30 fps, até 720p, destilado para 8 + 3 passos; cerca de 5 minutos para 2 s, 8–10 para 5 s e 35–52 para 20 s (768 × 512 a 704 × 704) num Mac mini M4 com 16 GB, no máximo 9,7 GB | com condições (LTX-2.x Community License, menos de US$ 10 milhões de receita) |

A página Licenças tem os termos completos. *Runtime preferido* em Ajustes decide entre Diffusers e MLX quando os dois
podem executar um modelo.

### Nomes no app

O lápis num cartão (e no painel da LoRA) dá a um modelo ou LoRA um nome próprio, por exemplo
*Juggernaut XL – fotos* para `JuggernautXL_v7_f8_SDXL`. Só o app usa esse nome: nas listas de modelos, na barra de
tarefas, no histórico e na visualização grande. A pasta e os arquivos mantêm os nomes, então tarefas, o histórico e
*Usar estes ajustes* continuam encontrando o modelo. O cartão mostra o nome da pasta abaixo do novo, e a busca encontra
os dois nomes. Deixe o campo vazio e salve para voltar ao nome da pasta. O nome é guardado como `display_name` no
`model.json` do modelo (`lora.json` para LoRAs), então não se perde quando o app é instalado de novo.

### LoRAs para um modelo

![LoRAs para um modelo](../screenshots/pt-BR/lora_finder.jpg)

<img src="../icons/layers.svg" width="14" height="14" alt="LoRAs"> no cartão de um modelo lista LoRAs feitas para esse modelo no Civitai ou no Hugging Face, as mais baixadas
primeiro. **Encontrar LoRAs** acima dos cartões faz o mesmo sem escolher um modelo antes. A lista segue a base do
modelo: um checkpoint Pony ou Illustrious recebe LoRAs de Pony ou Illustrious (com base no que o Civitai diz sobre o
checkpoint, ou no nome dele), um modelo FLUX.1 [dev] recebe LoRAs de FLUX.1 [dev], um modelo FLUX.2 [klein] 9B recebe
LoRAs de [klein] 9B. O menu ao lado da escolha de origem seleciona outra base, e o campo de busca (Return) restringe a
lista.

Cada cartão mostra uma prévia, os criadores, a base, downloads, curtidas, palavras-gatilho, o tamanho e uma linha sobre
a licença. **Instalar** coloca a LoRA nos downloads no topo da página; depois ela aparece em LoRAs e na página LoRA.
Para um repositório do Hugging Face com vários arquivos, o menu no cartão escolhe o arquivo. Para uma LoRA ou um modelo do Civitai com várias versões, o menu **Versão** escolhe uma (nome, base, data; *para outra base*, *instalada*); imagem, palavras-gatilho e tamanho acompanham a escolha. Uma segunda versão de algo instalado fica ao lado, com a versão no nome. Algumas LoRAs precisam de
um token de acesso ou de uma licença aceita na página delas; o cartão informa isso. A seta abre a página da LoRA no
navegador.

Enquanto a nudez não é permitida (Ajustes → Conteúdo), LoRAs e imagens para adultos ficam de fora: as que o Civitai
marca como adultas ou que têm tags ou nomes assim, e repositórios do Hugging Face com a tag *not-for-all-audiences*.
Com a nudez permitida, prévias marcadas como adultas ficam desfocadas até receberem um clique. As listas são lidas das
páginas públicas dos dois sites sem token e guardadas por dez minutos; uma busca não envia nada além da base e das
palavras buscadas.

### Encontrar modelos

![Encontrar modelos](../screenshots/pt-BR/model_finder.jpg)

**Encontrar modelos** acima dos cartões procura no Civitai ou no Hugging Face modelos completos feitos a partir de um
modelo base: checkpoints no Civitai, fine-tunes no Hugging Face (um repositório na estrutura do diffusers é baixado
inteiro; senão, o arquivo de checkpoint do nível superior; o menu do cartão escolhe outro arquivo). O menu ao lado
do seletor de fonte escolhe a base, organizada nos principais grupos de modelos (Stable Diffusion, SDXL, FLUX,
Qwen-Image, Z-Image, Krea · Ideogram · ERNIE, Anima · Lumina · Pony V7, Wan); a lista de LoRAs usa os mesmos grupos. *Todos os modelos base*, a primeira opção e onde *Encontrar modelos* começa, busca em todo o Civitai ou Hugging Face sem base; as palavras de busca restringem. ControlNets, IP-Adapters,
upscalers e LoRAs que o Hugging Face também lista como fine-tunes ficam de fora. *Formatos de arquivo* acima dos cartões explica o que bf16, fp8, GGUF, fp32, NF4 e semelhantes
significam num Mac e como a importação lida com cada um.

Os cartões são os mesmos das LoRAs: prévia, autores, base, downloads, curtidas, tamanho e licença. A verificação da
importação roda para cada cartão e mostra a memória que o modelo precisa; um modelo grande demais para a memória
deste Mac fica marcado com *streaming do SSD* (o **!** laranja explica): ele roda em streaming a partir do SSD, mais
devagar, com qualidade total. **Instalar** coloca o modelo nos downloads acima. Conteúdo adulto é tratado como nas LoRAs.

### Recomendados

![Modelos recomendados](../screenshots/pt-BR/models_recommended.jpg)

**Recomendados** lista modelos testados, com o menor Mac em que cabem (*Mac a partir de … GB de RAM*; em alguns pacotes, o menor em que foram testados)
comparado à memória deste Mac, e o tamanho do download. Um modelo que precisa de mais memória do que o Mac tem é marcado assim:

| Grupo | Modelos |
| --- | --- |
| **Modelos base** | Stable Diffusion 1.5 (+ Inpainting), SD 2.1, SDXL 1.0 (+ Inpainting), SDXL Turbo, SD 3.5 Medium / Large, FLUX.1 schnell (4/8 bits), Chroma1-Flash (rápido), Z-Image-Turbo, ERNIE-Image-Turbo, MOSS-Image, Ming-Image 0.2 Design, Fibo 2.0 Edit Turbo, FLUX.2 [klein] 4B / 9B, FLUX.2 [klein] 4B (MLX, 4 bit), Z-Image Turbo (MLX, 4 bit), LTX-2.3 / LTX-2.5 (vídeo) |
| **Modelos da comunidade** | GonzaLomo Chroma, DreamShaper 8, Realistic Vision 5.1, Counterfeit, DreamShaper XL Turbo, Juggernaut XL v9, RealVisXL V5.0, Animagine XL 4.0, NoobAI-XL 1.1, JANKU Illustrious XL, Anima Turbo, NetaYume Lumina v4, MOSS-Image 8-step (DMD) … |
| **Modelos explícitos** | só listados quando a nudez é permitida em Ajustes |

Alguns modelos precisam de um token de acesso (Ajustes → Tokens de acesso) ou de uma licença aceita na página deles no
Hugging Face. A linha informa isso e tem um link para a página. Aceitar a licença cabe a você; o app nunca faz isso por
você.

**Pacotes MLX em 4 bits**: *FLUX.2 [klein] 4B (MLX, 4 bit)* e *Z-Image Turbo (MLX, 4 bit)* são pacotes prontos em 4
bits da mflux-community (Apache 2.0) para o runtime MLX. Eles baixam 4,6 e 5,9 GB em vez dos modelos completos, nada é
convertido no Mac, e cabem num Mac com 16 GB. Eles só criam imagens a partir de texto, como dizem a etiqueta *Só texto
para imagem (MLX)* e o seu **ⓘ** no cartão: Imagem para imagem, Inpainting e a Tela de IA não os oferecem, e um
trabalho com uma imagem de partida, uma máscara, referências ou uma imagem de controle para com um aviso. Para isso,
instale o modelo completo ao lado do pacote. Num Mac mini M4 com 16 GB (MEASUREMENTS
7dk), o klein 4B foi instalado em cerca de 50 s e criou uma imagem de 1024 px em 49 s (a primeira em 62 s, com o
carregamento), com 7,0 GB no máximo; o Z-Image Turbo foi instalado em cerca de 55 s e levou 145 s por imagem (a
primeira 155 s), 8,3 GB no máximo. Por passo eles são tão rápidos quanto os modelos completos no MLX; o que economizam
é a primeira inicialização: a primeira imagem do Z-Image Turbo saiu 70 s antes do que a partir do repositório completo
de 16 bits.

### Adicionar

![Adicionar um modelo](../screenshots/pt-BR/models_add.jpg)

**Adicionar** importa um modelo ou LoRA que não está na lista:

| Origem | Entrada |
| --- | --- |
| **Hugging Face** | repositório, por ex. `stabilityai/sdxl-turbo`, opcionalmente um arquivo dele (`.safetensors`, `.gguf`) |
| **Civitai** | a URL da página do modelo (com `modelVersionId` para uma versão específica); arquivos `.safetensors` e `.gguf` |
| **Arquivo** | um arquivo `.safetensors`, `.gguf` ou `.ckpt` no Mac |
| **Pasta** | uma pasta de modelo no formato diffusers ou uma pasta de modelo deste app. Ela é usada no local e não é copiada. |

**Verificar** mostra, antes de qualquer download, o que é o modelo (modelo ou LoRA, arquitetura), o tamanho do
download, quanta memória ele precisa, se será comprimido, se a licença precisa ser aceita antes, e as palavras-gatilho
de uma LoRA. Um repositório do Hugging Face sem um modelo completo (sem formato diffusers, só arquivos únicos, como
quantizações GGUF) responde com a lista dos arquivos de modelo e seus tamanhos; um clique num arquivo verifica esse
arquivo. **Baixar** (Hugging Face, Civitai) ou **Importar** (arquivo, pasta) então o inicia; o campo de nome e o menu de
compressão ao lado são opcionais.

O Qwen-Image 2.1 aparece marcado como *Só pesquisa* na verificação e no seu cartão; o **!** ao lado diz que a sua
licença (Qwen Research License) só permite pesquisa e avaliação: nem o modelo nem as suas imagens podem ser usados
comercialmente. Os downloads do Hugging Face não usam o Xet, a transferência mais nova do Hugging Face: com ele um
download ficou parado 26 minutos no Mac mini; sem ele os dois pacotes MLX (9,8 GB) chegaram em 2:14 min (MEASUREMENTS
7dk).

Com um link do Civitai, a verificação também lista as versões do modelo: o menu verifica outra, e versões que este Mac não consegue executar aparecem em cinza com o motivo.

**De uma página do Hugging Face**: um link `vulkara://import/hf?repo=dono/nome` (a partir da 0.11.0, por ex.
“Use this model” no Hugging Face quando o VulKara estiver listado lá) abre Adicionar com o repositório preenchido; ele
só é verificado quando você clica em Verificar, e o download só começa quando você clica em Baixar. Se o formulário já
tiver outra entrada, o VulKara pergunta antes de substituí-la; durante uma importação, o link não é aplicado (um aviso
informa). Qualquer outro link é ignorado.

O que acontece na importação:

- **Nomes**: sem um nome escolhido por você, a importação de um arquivo recebe o nome do arquivo, que muitas vezes
  indica a variante (`flux1-schnell-Q4_K_S`). Um arquivo com nome genérico (`model.safetensors`,
  `pytorch_lora_weights.safetensors`, `adapter_model.safetensors` …) recebe em vez disso o nome do repositório do
  Hugging Face.
- **Arquivos já existentes**: codificadores de texto, VAEs e outras partes que outro modelo instalado já tem (o mesmo
  arquivo, o mesmo tamanho) são vinculados ou copiados de lá em vez de serem baixados de novo. Um checkpoint Chroma de
  arquivo único, por exemplo, usa o codificador de texto T5 e o VAE do FLUX.1.
- **Planejamento de memória**: o importador calcula de quanta memória o modelo precisa no máximo (*precisa de cerca de … GB de RAM* no
  cartão) e compara com a memória deste Mac menos a reserva (Ajustes → *Memória mantida livre para outros apps*).
  Quando não cabe, a **Compressão** armazena partes grandes em 8 ou 4 bits; quando nem isso basta e o modelo permite, ele
  é marcado para streaming do SSD (veja abaixo). Um modelo que ainda assim não cabe é marcado com *Precisa de mais
  memória do que este Mac tem*, e **Importar mesmo assim** o importa de qualquer forma.
- **Em etapas**: antes do streaming, um modelo que não cabe junto com o codificador de texto roda em etapas: um prompt
  novo é codificado só com o codificador de texto (o modelo não fica na memória enquanto isso) e depois o modelo é
  carregado em 8 bits e faz a imagem. Um prompt do cache de prompts não precisa de nenhum dos dois passos. É assim que
  o Qwen-Image 2.1 roda num Mac de 16 GB: mais ou menos tão rápido quanto em streaming de 16 bits (1830 s em vez de
  1700–1860 s a 1024 px e 40 passos), com menos memória e sem ler cerca de 380 GB do SSD por imagem. *Sempre* em
  Ajustes → Motor → *Carregar modelos grandes parte por parte do SSD* faz streaming em 16 bits no lugar disso.
- **Em 4 bits**: antes do streaming, um modelo que não cabe nem em 16 nem em 8 bits mantém o denoiser na memória em 4
  bits (comprimido uma vez num processo próprio e guardado; a primeira imagem leva alguns minutos a mais). No Mac mini de
  16 GB, o FLUX.1 dev a 768 px levou 18,9 s por passo em vez de 34,4 s com streaming e o FLUX.2 [klein] 9B 17,0 em vez
  de 22,3 s, sem ler do SSD; a 1024 px os dois tão rápidos quanto com streaming. *Sempre* usa o streaming em 16 bits.
- **Streaming do SSD**: um modelo de 16 bits que não cabe na memória pode rodar mesmo assim: o denoiser dele é gravado
  uma vez, bloco por bloco, no *Cache do streaming do SSD* (cerca do dobro do tamanho do modelo, na pasta do modelo ou
  na pasta definida em Ajustes), e enquanto uma imagem é gerada cada bloco é carregado logo antes de rodar. É lento,
  pois cada passo lê o denoiser inteiro do SSD, mas roda onde nada mais cabe. Um SSD interno rápido é bem mais rápido
  que um disco externo. Quando o codificador de texto sozinho não deixa espaço (Qwen-Image 2.1 num Mac com 16 GB), ele
  é comprimido uma vez (para 8 bits; para 4 bits só onde nem isso cabe) e guardado em cache; a primeira imagem leva vários minutos a mais por isso. Num Mac de 16 GB o pico de memória do Qwen-Image 2.1 (medido: cerca de 12,3 GB a 768²) ocorre ao codificar um prompt novo, quando o codificador de texto de 8 bits é carregado, não ao gerar a imagem (cerca de 10,7 GB); a compressão única carrega os pesos de 16 bits num processo separado e pode usar o swap por um tempo. O que o codificador de texto tira de um prompt fica guardado no disco (`prompt_cache` na pasta de dados do VulKara, até 2 GB, os menos usados saem primeiro): o mesmo prompt, também depois de reiniciar, não precisa mais do codificador de texto. Arquivos
  GGUF (e arquivos FP8, que viram GGUF na importação) também fazem streaming: na primeira vez, o arquivo é
  descompactado no cache de streaming, o que leva alguns minutos e ocupa tanto espaço em disco quanto o modelo de 16
  bits.
- **O MLX passa para o Diffusers**: o runtime MLX não faz streaming. Quando ele tem memória de menos para um modelo
  FLUX.1, FLUX.2 [klein] ou Z-Image (por ex. FLUX.1 [dev] num Mac com 16 GB), a tarefa continua com o Diffusers, que
  faz o streaming do SSD; as tarefas seguintes com esse modelo vão direto para lá. O bloco da tarefa informa isso
  enquanto ela roda, as imagens dela levam um **ⓘ** que mostra isso quando o ponteiro está sobre ele, e a visualização
  grande e o histórico mostram isso como *Nota*. O Krea 2, que só o MLX executa, libera o codificador de texto
  depois de ler o prompt num Mac pequeno: ele cabe em 16 GB, e um prompt novo carrega o modelo de novo. Isso leva cerca
  de 12 segundos, pois o modelo de 4 bits é salvo uma vez ao lado dele (`mlx_q4` na pasta do modelo, cerca de 9 GB) na
  primeira inicialização, quando o disco tem espaço. Z-Image, ERNIE-Image e FLUX.2 [klein] com MLX são salvos do mesmo
  jeito na primeira inicialização (`mlx_q8` ou `mlx_q4`; Z-Image Turbo de 8 bits cerca de 10 GB, klein 4B 4,3 GB): as
  inicializações seguintes leem só isso (Z-Image Turbo num Mac mini M4: 10 em vez de 30 GB, a primeira imagem 188 em vez
  de 214 segundos).
  Um Qwen-Image 2.1 importado por você roda pelo MLX só onde cabe: a partir de 36 GB, em 4 bits, liberando o
  codificador de texto depois do prompt (cerca de 26,5 GB no máximo com os 3 GB que ele comprovadamente precisa acima
  do plano; calculado, não medido). Com 16, 24 e 32 GB ele
  continua no Diffusers como antes, e o trabalho diz *Grande demais para o MLX neste Mac: continuando com Diffusers*;
  num Mac mini M4 com 16 GB uma imagem de 768 px com 8 passos levou ali 6:41 min (MEASUREMENTS 7dk). Pelo MLX ele cria
  imagens a partir de texto; edições com uma imagem continuam no Diffusers. Um LoRA que o MLX não consegue aplicar
  também manda o trabalho para o Diffusers (*O MLX não consegue aplicar este LoRA: continuando com Diffusers*).

  ![Nota no histórico: gerada com o Diffusers em vez do MLX](../screenshots/pt-BR/history_note.jpg)

### Radar

![Radar de modelos](../screenshots/pt-BR/models_radar.jpg)

**Radar** mostra modelos de imagem recém-publicados e diz, para cada um, o que o VulKara faria com ele. Fica desligado
até você ligá-lo (**Ligar** na aba, ou Ajustes → Privacidade). Aí ele procura uma vez por semana, alguns segundos
depois de abrir o app e nunca enquanto imagens são geradas; **Procurar agora** pergunta na hora. Ele só lê listas
públicas:

- **Hugging Face**: os modelos de texto para imagem mais novos e os em alta, no formato diffusers, de arquivo único,
  GGUF ou MLX. LoRAs e adaptadores ficam de fora; ajustes finos e quantizações de um modelo são contados nele
  (*3 derivados*) em vez de aparecerem um a um.
- **Comfy-Org** no Hugging Face: os repositórios deles com um modelo de difusão.
- **mflux**: os modelos novos das notas de versão no GitHub.
- **Civitai**: checkpoints sobre um modelo base que o VulKara ainda não conhece (um cartão por base, sem misturas de
  famílias conhecidas; sem conteúdo adulto quando nudez não está permitida nos Ajustes).

A aba começa com um cartão explicativo: o que é o radar, os três passos (*Ver*, *Verificar*, *Importar*), quando
procurou pela última vez, **Procurar agora** e uma legenda de todas as etapas. Abaixo, cada modelo tem **uma só
entrada**, mesmo que esteja em vários lugares (no autor, na Comfy-Org, no mflux ou no Civitai; cópias de outras contas
são apenas contadas, não listadas). Uma entrada mostra o nome, a etapa, *Instalado* se você tem o modelo, uma frase
sobre o que a etapa significa para você, uma linha de dados (família, licença, número de fontes ou cópias) e os
botões **Infos**, **Verificar** (onde cabe) e **Importar…**. Um clique no nome também abre as informações. **Verificar** só aparece em modelos ainda não recomendados cujo repositório original tem o formato Diffusers, nunca em cópias; em um modelo recomendado, **Importar…** preenche o repositório recomendado. As etapas:

| Etapa | Significado |
| --- | --- |
| **Recomendado, medido com 16 GB** | em Recomendados e medido num Mac com 16 GB |
| **Recomendado, testado com 24 GB** | em Recomendados, testado num Mac com 24 GB |
| **A família funciona, este modelo não testado** | depois de **Verificar**: a importação o aceitaria; o resultado traz o plano de memória |
| **O runtime consegue, o VulKara ainda não** | uma família que o VulKara ainda não roda, ou uma novidade da Comfy-Org ou do mflux sem família do VulKara |
| **Não suportado** | depois de **Verificar**: o motivo que a importação deu |
| **Não verificado** · família | as tags ou o modelo base indicam uma família; nada foi verificado ainda |
| **Desconhecido** | nenhuma família reconhecível |

Um nome ou uma tag sozinhos nunca fazem um modelo "funcionar": no máximo *Não verificado*. **Verificar** (modelos do
Hugging Face com estrutura do Diffusers, ainda não recomendados) roda a verificação da importação sem baixar nada: lê
a lista de arquivos e os cabeçalhos dos arquivos do modelo (poucas requisições pequenas) e define *A família funciona*
ou *Não suportado*; o resultado fica guardado. Se a própria verificação falhar (sem conexão, licença não aceita), a
entrada mostra o erro e mantém a etapa. Entradas do Civitai não têm verificação (seria preciso baixar).

**Infos** abre uma janela própria, como a visualização grande de uma imagem no Histórico, não uma página da web: o
nome e a etapa, *O que isso significa para você?*, *Do que se trata* (um texto curto da ficha do modelo, lido ao abrir
a janela e depois guardado; se a seção faltar, não foi possível lê-la), uma tabela de dados, *Onde está* (cada fonte
com tipo e nome, mais o número de cópias de outras contas), *Resultado da verificação com o VulKara* quando existir, e
os botões **Verificar**, **Importar…** e **Fechar**. **Importar…** leva a janela principal a Modelos → Adicionar com o
nome do modelo preenchido; nada é baixado até você iniciar a importação lá. **Verificar** na janela verifica a entrada
da lista. Um modelo instalado recebe a marca *Instalado*. As entradas ficam 60 dias. A aba mostra quando procurou pela
última vez. Sem conexão, a última lista fica e a aba diz que a última busca não encontrou conexão. Num Mac mini M4 a
primeira busca levou uns 4 segundos e encontrou 59 modelos.

![Janela de informações do radar](../screenshots/pt-BR/radar_info.jpg)

A tabela mostra *Família* (ou *ainda não atribuída*), *Formato* (p. ex. *arquivo único*, com a etiqueta da biblioteca), *Tamanho*, *Licença*, *Acesso*, *Encontrado* e *Pipeline*. O *Tamanho* é lido no Hugging Face ou no Civitai ao abrir a janela e guardado por 30 dias: no Hugging Face e no Comfy-Org é o repositório inteiro (todos os arquivos juntos; **Verificar** mostra o que o VulKara baixaria), no Civitai o download da versão mais recente, e no mflux não há tamanho. Cada fonte tem um link (**Abrir no Hugging Face**, **Abrir no Civitai**, **Abrir o release no GitHub**) que abre no navegador. Num modelo que o runtime já roda mas o VulKara ainda não, a frase sob *O que isso significa para você?* diz por quê (um pacote do ComfyUI da Comfy-Org, uma versão do mflux ou uma família que o VulKara conhece mas ainda não consegue rodar).

**Informar um teste** ajuda o projeto a saber o que funciona: escolha o *Resultado* (*Roda* ou *Não roda*) e *Com o quê* você rodou (VulKara, ComfyUI ou mflux), e opcionalmente o *Tempo por imagem* em segundos e uma observação (até 300 caracteres). A janela mostra, linha a linha, o texto em inglês que vai para o GitHub. **Abrir no GitHub** (ativo quando resultado e programa estão escolhidos; até lá uma linha abaixo diz o que falta, e o formulário começa na primeira escolha) abre no navegador uma issue já preenchida; nada é enviado até você publicá-la lá (é preciso uma conta do GitHub). O texto contém o modelo, o link da fonte, a etapa, suas respostas, nome, chip e memória do Mac e as versões do macOS e do VulKara, mas nenhum caminho, nenhum nome de usuário e nenhum log.

Até onde o radar olha para trás: a lista de modelos novos do Hugging Face contém cada envio de texto para imagem, inclusive LoRAs (cerca de 60 por dia em dezembro de 2026); o radar lê dela aproximadamente os últimos 8 dias, e os arquivos GGUF novos (poucos LoRAs) de várias semanas. *Recomendado, testado com 24 GB* é verde como *medido com 16 GB*, mas com contorno. Se você verificar um modelo na lista, uma janela de informações aberta dele mostra o resultado na hora.

### Atualizações

![Atualizações de modelos](../screenshots/pt-BR/models_updates.jpg)

**Atualizações** lista os modelos instalados (com o nome que o app mostra) que têm uma versão mais nova lá de onde vieram; a aba mostra quantos.
Fica ligada por padrão (Ajustes → Privacidade) e verifica uma vez por dia, alguns segundos depois de abrir o app e
depois de cada importação (então só o modelo novo), nunca enquanto imagens são geradas ou algo é instalado; **Verificar agora** pergunta na
hora. Na primeira vez que você abre a aba, um aviso diz o que é consultado e leva ao ajuste.

- **Hugging Face**: um modelo só conta como atualizado quando um dos seus arquivos de modelo mudou no repositório: a
  importação (desde a 0.11.6) guarda a versão do repositório e os checksums dos arquivos do modelo, e a verificação os
  compara. Uma descrição alterada não é atualização. Importações antigas de arquivo único comparam o checksum que
  guardaram, a não ser que o arquivo tenha sido convertido na importação (um arquivo FP8 salvo como GGUF): o checksum
  é o do arquivo convertido. Essas importações e as importações antigas de pasta não têm o que comparar e aparecem em
  *Não verificáveis*, assim como modelos num repositório de acesso restrito que não responde sem token e páginas
  removidas.
- **Civitai**: uma versão mais nova do mesmo modelo (SafeTensor ou GGUF), também para um arquivo importado do disco
  que a busca pelo checksum associou no Civitai.

**Atualizar** importa a versão mais nova como qualquer importação (plano de memória, compressão, a regra dos 50 GB)
com o nome *Nome (data)*; o modelo antigo fica. Quando essa importação termina, essa versão deixa de ser oferecida ao modelo antigo e o VulKara pergunta se deve remover o
modelo antigo: OK o move para a Lixeira, Cancelar mantém os dois. **Ocultar** oculta essa versão; uma posterior aparece
de novo. As LoRAs têm a própria verificação na página LoRA.

## 16. Histórico

![Histórico](../screenshots/pt-BR/history.jpg)

Todas as tarefas concluídas, as mais recentes primeiro, com todos os ajustes. Uma imagem que não está mais onde foi
salva (outro disco, uma pasta movida) é encontrada de novo pelo nome na pasta `pictures` do histórico ou na pasta de
imagens; o histórico passa a guardar o novo caminho (resultados e favoritos; o arquivo anterior fica como
`entries.jsonl.before-repair-<data>`).

- **Buscar** encontra palavras em prompts, nomes de modelos e rótulos.
- **Selecionar**: um clique seleciona um item, ⌘ + clique adiciona ou remove um, ⇧ + clique seleciona um intervalo, ⌘A
  seleciona tudo e Esc limpa a seleção.
- **Abrir**: clique duplo, ↩ ou Espaço abre a visualização grande.
- **⌫** move os itens selecionados **para a Lixeira**, junto com os arquivos, depois de uma confirmação.

O painel de um item mostra a imagem grande (até metade da largura da janela; uma imagem em retrato só tão alta quanto uma quadrada) e, abaixo dela, no terço esquerdo,
todos os seus botões, um embaixo do outro: **Favorito**, **Salvar como**, **Mostrar no Finder**, **Compartilhar** e **Copiar imagem** para cada
imagem, depois os três botões do item. Ao lado, separados por uma linha, ficam os ajustes e depois o prompt e o prompt negativo, cada um com seu título. Eles continuam
ali enquanto a visualização grande está aberta. **Tempo de geração** mostra quanto a tarefa levou (com o carregamento) e
seus segundos por passo (itens a partir da 0.7.10): uma imagem muito mais lenta que as anteriores chama a atenção.

- **Usar estes ajustes** devolve prompt, modelo, estilo, tamanho, seed, LoRAs e todos os outros ajustes à página de
  onde a tarefa veio. O modelo é encontrado mesmo quando a pasta dele foi movida.
- **Remover item** tira o item do histórico; os arquivos ficam.
- **Mover para a Lixeira** remove o item e move os arquivos dele para a Lixeira do macOS.

**Compartilhar** abre o menu de compartilhamento do macOS: Mail, Mensagens, AirDrop e todo app que se oferece ali,
como WhatsApp ou Telegram. **Copiar imagem** coloca a imagem na área de transferência para colá-la em qualquer app,
também no Signal ou no Threema.

O histórico fica em uma pasta própria, que pode ser alterada em Ajustes.

### Favoritos

![Favoritos](../screenshots/pt-BR/favorites.jpg)

Toda imagem tem um pequeno **coração** no canto superior esquerdo, nos resultados das páginas e no histórico. Ele
aparece quando o ponteiro está sobre a imagem; um clique marca a imagem como favorita e o coração fica, preenchido.
Outro clique tira a marca. Quando uma tarefa gerou várias imagens, cada uma é marcada separadamente; no painel do
histórico, cada imagem tem seu próprio botão **Favorito**.

A página **Favoritos**, um item próprio na *Biblioteca* da barra de navegação, mostra só as imagens marcadas, as mais recentes primeiro, e funciona como o histórico:
busca, seleção, visualização grande e painel são iguais. Uma imagem cujo coração é desmarcado sai da página.
As marcas ficam guardadas com o histórico, então um item removido leva seus favoritos junto.

## 17. Dicas e truques

![Dicas e truques](../screenshots/pt-BR/tips.jpg)

**Dicas** na navegação reúne ajuda com prompts e orientações: como um prompt é construído, anatomia convincente (mãos,
rostos, olhos, poses), detalhes e materiais, iluminação, como trabalhar com LoRAs, auxiliares populares e o que cada
tipo de modelo pede (estilo de prompt, passos, guidance, prompt negativo sim ou não, tamanhos), do SD 1.5 ao vídeo com
Wan 2.2, ERNIE-Image, MOSS-Image, Ming-Image, Fibo 2.0, FLUX 3, Anima, Lumina 2 e AuraFlow (Pony V7).

- **Para o seu modelo** vem primeiro: as dicas para o modelo escolhido na página Texto.
- **Buscar** encontra as dicas que contêm todas as palavras digitadas.
- Os prompts de exemplo têm um botão de **copiar**. Imagens pequenas mostram o efeito de uma dica, cada linha com um
  prompt e uma seed: um prompt curto contra um detalhado (mãos, olho, cabelo, um bule, uma rua à noite, pele), uma LoRA
  com os pesos 0, 0,5, 1 e 1,5 (de nenhum efeito até uma imagem que se desfaz) e uma imagem de pose com o resultado
  sem a pose e com ela nos pesos 0,5 e 1. Em *Geral*, um prompt em cinco tipos de modelo, e um modelo com cinco valores
  de guidance, quatro seeds e quatro quantidades de passos. Cada tipo de modelo tem um par próprio: um prompt simples
  contra o prompt da dica com a mesma seed. O **ⓘ** ao lado de uma imagem mostra o prompt dela, e o
  botão ao lado o copia.
- As imagens de exemplo levam o ícone da UE *AI GENERATED*, pequeno, no canto inferior direito.
- Um clique em uma imagem a abre em tamanho grande; ← e → percorrem as imagens da mesma dica, e Esc ou um clique fora
  dela a fecha.
- **Fontes**, no fim da lista, reúne as fontes públicas na internet de onde as dicas vêm (escritas com nossas próprias
  palavras, sem pretensão de completude); as dicas em si não as citam.

## 18. A visualização grande

![Visualização grande](../screenshots/pt-BR/viewer.jpg)

Clicar em um resultado o abre em uma **janela própria**; uma faixa translúcida na parte de baixo de cada uma dessas imagens
avisa isso ("Clique para ver a prévia"; na interface web remota "Clique para ver a
visualização grande"). Várias visualizações grandes podem ficar abertas ao
mesmo tempo; voltar para a janela principal fecha todas. Quando o app está em tela cheia, a visualização grande abre como uma janela sobre ele, no mesmo espaço (em vez
de um espaço de tela cheia próprio sem barra de título), assim ela nunca deixa o app fora de alcance.

- **←/→** (ou as setas nas laterais) vão para a imagem anterior ou seguinte da mesma página.
- **Zoom**: ⌘ + rolagem, pinça, **⌘+** / **⌘−** / **⌘0** sobre a imagem ou seus pequenos controles; arrastar com o mouse, com
  Espaço pressionado ou o botão do meio do mouse a movem. A próxima imagem abre ajustada de novo.
- O **×** no canto superior direito, ou **Esc**, fecha a janela; ela tem um botão de fechar próprio porque uma janela
  sobre um app em tela cheia não tem barra de título.
- O painel lateral tem só botões; o prompt e os ajustes ficam no histórico.
- **Salvar como**, **Mostrar no Finder**, **Compartilhar** (o menu de compartilhamento do macOS) e **Copiar imagem**
  (na área de transferência).
- **Usar estes ajustes**: prompt, ajustes e seed de volta ao formulário.
- **Imagem para imagem**, **Inpainting**, **Imagem para vídeo**, **Ampliar** enviam a imagem para essa página da
  janela principal.

## 19. Ajustes

![Ajustes](../screenshots/pt-BR/settings.jpg)

### Runtimes

| Runtime | Tamanho | Executa |
| --- | --- | --- |
| **Diffusers (Apple GPU)** | ~0,9 GB | SD 1.x/2.x, SDXL, SD 3.5, FLUX.1, Chroma, FLUX.2, Qwen-Image e Qwen-Image 2.1, Z-Image, arquivos GGUF e FP8, LoRAs, ControlNet; também o importador, a detecção de pose, a restauração de fotos e o filtro de conteúdo. O Qwen-Image 2.1 precisa do diffusers 0.41: um runtime instalado antes disso avisa e o recebe com **Atualizar** |
| **MLX** | ~1 GB | modelos FLUX e Z-Image (como repositório, texto para imagem), em geral mais rápidos e mais leves; Krea 2, Ideogram 4, FLUX 3 Image Klein e Fibo 2.0 para Macs com 16 GB; pacotes prontos em 4 bits do FLUX.2 [klein] 4B e do Z-Image Turbo (só texto para imagem); um Qwen-Image 2.1 importado por você a partir de 36 GB (calculado, não medido) |
| **ComfyUI** | ~1,5 GB | opcional: Anima, Lumina 2, Pony V7, MOSS-Image, Ming-Image, Fibo 2.0, vídeo com Wan, ampliação |

Cada runtime é um ambiente Python separado na pasta de runtimes. **Atualizar** o instala de novo com os pacotes com
que esta versão do VulKara foi testada: cada pacote numa versão fixa, então uma nova versão de algum deles não
consegue quebrá-lo; isso também conserta um runtime que recebeu um pacote com defeito. Depois de uma atualização do
app, o VulKara faz isso sozinho no primeiro início, quando a nova versão traz outro conjunto. **Remover** apaga o
runtime; os modelos ficam onde estão.

#### Verificação de atualizações

Uma vez por dia (Ajustes → Privacidade, ativado por padrão), alguns segundos depois do início e nunca enquanto algo está sendo gerado ou instalado, o VulKara consulta
o pypi.org e o GitHub por versões mais novas da peça principal de cada runtime instalado: diffusers para o Diffusers,
mflux para o MLX, o próprio ComfyUI para o ComfyUI. **Verificar agora** consulta na hora; o último resultado fica
guardado e é mostrado quando a página abre.

- *Atualização disponível: diffusers 0.41.0 → 0.42.1*: **Atualizar** instala essa versão. Um pequeno ponto no ícone de
  Ajustes indica que há uma.
- *Atualizado (…)*: nada a fazer.
- Uma atualização só vai até as versões com que esta versão do VulKara foi testada. Uma versão mais nova é mencionada
  (*… foi lançado; esta versão do VulKara usa …*) e chega com uma atualização do app, depois de testada.
- *não foi possível verificar*: sem conexão, ou o servidor não respondeu; não há nada de errado com o runtime.

Nenhum token é enviado, nem nada sobre seus arquivos; só as listas públicas de versões são lidas.

#### Atualizações do app

A cada 15 minutos, com o mesmo ajuste e nunca enquanto imagens são criadas (e **Verificar atualização** na página Novidades, ou **Verificar atualização…** no menu do app e no da barra de menus, que abre essa página e verifica na hora) o VulKara pergunta ao GitHub pela sua
versão mais recente. Se houver uma mais nova, um cartão no canto avisa: **Atualizar e reiniciar** baixa a versão,
verifica (o checksum SHA-256 que o GitHub informa para o arquivo, a versão dentro dele, a assinatura Developer ID das
versões do VulKara e o Gatekeeper) e a coloca no lugar do app quando o VulKara é encerrado; depois a nova versão
inicia. **Notas da versão** abre as notas da versão, **Mais tarde** esconde o cartão até a próxima versão.
A barra de título de cada página mostra a versão (*v0.7.9*, um clique abre Novidades) ou, com uma mais nova,
*Atualização para a versão … disponível!*: um clique traz o cartão de volta. Se algo
ainda estiver em andamento (imagens, downloads, um treinamento, a instalação de um runtime, uma descrição de imagem ou a
exportação de um modelo), o cartão mostra e oferece **Atualizar depois** (o VulKara atualiza e reinicia assim que
terminar; **Não esperar** desfaz isso; enquanto isso nada novo começa) ou **Interromper e atualizar agora** (pergunta antes; um runtime sendo instalado
termina primeiro). Só atualiza um app numa pasta onde ele pode escrever (em Aplicativos, não aberto
pela imagem de disco). Instalado com o Homebrew? Funciona igual; `brew upgrade --cask vulkara` também.

### Pastas

| Pasta | Padrão | Observação |
| --- | --- | --- |
| Modelos | `~/VulKara/models` | |
| LoRAs | `~/VulKara/loras` | |
| Imagens e vídeos | `~/VulKara/images` | Os novos resultados vão para cá; os anteriores ficam onde estão. |
| Histórico | pasta de dados do app | Uma pasta nova recebe uma cópia do histórico atual. |
| Modelos auxiliares | `~/VulKara` | ControlNets, detecção de pose e profundidade, filtro de conteúdo; baixados quando necessários pela primeira vez. |
| Runtimes | pasta de dados do app | Depois de uma mudança, os runtimes são instalados de novo na pasta nova. |
| Cache do streaming do SSD | na pasta de cada modelo | Os blocos dos modelos carregados parte por parte do SSD (cerca de duas vezes o tamanho do modelo). Aqui é criada uma pasta por modelo. Em um SSD interno rápido, o streaming é mais rápido do que em um disco externo. |

Todas as pastas podem ficar em um disco externo. **Escolher** abre o diálogo de pastas do macOS, a única forma de
definir uma pasta; **Padrão** volta à pasta padrão.

### Motor

- **Runtime preferido**: para modelos que tanto o Diffusers quanto o MLX podem executar. As opções são Automático,
  Diffusers e MLX.
- **Compressão dos modelos importados**: Quando necessário, Nunca, 8 bits ou 4 bits. Vale para novas importações.
- **Memória mantida livre para outros apps**: 0 significa automático (20 %, no mínimo 4 GB).
- **Carregar modelos grandes parte por parte do SSD**: *Quando necessário* (padrão), *Sempre* ou *Nunca*. Permite
  executar modelos que não cabem na memória, com velocidade menor; veja [streaming do SSD](#adicionar). O lugar dos blocos é
  definido em Pastas → *Cache do streaming do SSD*.
- **ComfyUI: carregar modelos GGUF por partes a partir do SSD**: ligado (padrão). O ComfyUI libera o codificador de texto de
  um modelo depois de codificar o prompt quando sobra menos memória do que os ajustes mantêm livre. Um modelo do
  ComfyUI em GGUF (Wan 2.2 14B) que nem assim cabe na memória mantém só uma parte nela e lê o resto do arquivo a cada
  passo. O Pony V7 (Q8_0, 1024 px) agora cabe em 16 GB sem o codificador de texto e é carregado inteiro: 47 s por passo
  em vez de 65 s por partes; em 24 GB 44 s (por partes levaria 50 s). Modelos que cabem não são afetados; os
  safetensors são sempre lidos inteiros.
- **Liberar a memória quando ocioso**: *Após 10 min* (padrão), 5, 30 ou 60 min, ou *Nunca*. Sem nenhum trabalho por
  esse tempo, os motores liberam o modelo carregado e a memória volta para os outros programas; a próxima imagem o
  carrega de novo. Medido com Z-Image Turbo (MLX): depois de uma imagem os motores ocupavam 7,5 GB e, liberados, 1,1 GB.
- **Cache de passos**: *Desativado* (padrão), *Leve* ou *Forte*. Passos que mal mudam a imagem reaproveitam o passo
  anterior em vez de serem calculados por completo; um modelo em streaming nem lê esses blocos do SSD. FLUX.1 [dev]
  com 28 passos: *Leve* reaproveita cerca de 5 passos (cerca de 1,2× mais rápido, a imagem praticamente igual), *Forte*
  cerca de 15 (cerca de 2× mais rápido, a mesma imagem com um pouco menos de detalhes finos). Funciona para modelos
  FLUX.1 com o runtime Diffusers; o cache do diffusers não conhece os blocos do FLUX.2, do Qwen-Image 2.1 e do Z-Image,
  e SD 1.x, SDXL e Chroma são calculados por completo de qualquer forma, então para eles o ajuste não muda nada (o
  registro informa isso). Um resultado feito com passos reaproveitados informa isso na nota (quantos de quantos).

![Ajustes → Motor](../screenshots/pt-BR/settings_engine.jpg)

Pastas e ajustes do motor alterados chegam aos motores antes da próxima tarefa: eles são reiniciados nesse momento,
então o próximo modelo é carregado de novo.

### Aparência

**Claro ou escuro**: *Sistema* (o padrão) segue o ajuste do macOS e muda junto com ele; *Claro* e *Escuro* mantêm o app
nesse modo. As janelas de visualização grande mudam junto. A tela de abertura fica escura nos dois. As capturas de tela
deste guia mostram o modo claro.

**Idioma**: *Sistema* (o padrão) usa o primeiro entre inglês, alemão, espanhol e português (Brasil, Portugal) na lista de idiomas do
macOS (Ajustes do Sistema → Geral → Idioma e Região); se não houver nenhum, inglês. Você também pode escolher um
deles. O app muda na hora, em todas as janelas, sem reiniciar. Nomes de modelos, LoRAs e samplers, prompts, os
registros, o relatório de problema e as mensagens de erro dos motores continuam em inglês. Os números usam o
separador decimal do idioma; com *Sistema*, as datas seguem a região do macOS.

### Conteúdo

- **Permitir nudez nos resultados**: desativado por padrão. Desativado, resultados com nudez não são exibidos, e LoRAs e
  imagens de prévia para adultos ficam fora das listas. Independentemente deste ajuste, conteúdo sexual envolvendo
  menores é sempre recusado. Veja [Regras de conteúdo](#21-regras-de-conteúdo).
- **Tocar um som quando a fila terminar**: ativado por padrão. Ele toca quando toda a fila termina, não após cada
  tarefa.

### Acesso remoto

![Ajustes → Acesso remoto](../screenshots/pt-BR/settings_remote.jpg)

Abra o VulKara em um navegador em outro dispositivo na sua rede doméstica ou conectado por VPN — um celular, um
tablet, outro computador — para ver o status atual das suas imagens, digitar e iniciar novas ideias quando estiver
fora ou ver e baixar imagens prontas no histórico. Só este Mac faz o cálculo; nada vai para a internet.

- **Permitir acesso remoto**: desativado por padrão. Ativado, o Mac serve as páginas e a linha abaixo mostra *Ativo*.
- **Porta**: 8787 por padrão. Se estiver ocupada, a próxima livre é usada; o endereço mostra a porta que realmente
  obteve.
- **Criptografado (HTTPS)**: ativado por padrão. O VulKara cria uma pequena autoridade de certificação própria deste
  Mac e com ela o certificado com que a interface web funciona; os links passam a começar com https://. Necessário
  para **Compartilhar** e **Copiar imagem** no navegador, e o token não passa mais pela rede em texto claro.
  Desativado: HTTP simples.
- **Acessível em**: um link para cada rede em que o Mac está, com o token de acesso já incluído. Abra-o no outro
  dispositivo; o token fica guardado lá, então é digitado só uma vez. O ícone de copiar à direita de um link o copia
  (*Copiar link* enquanto o ponteiro está sobre ele), e o **código QR** abre o mesmo link ao ser escaneado com a
  câmera de um celular ou tablet.
- **Certificado para seus dispositivos**: abra este link uma vez em cada dispositivo e instale o certificado; a
  partir daí o navegador abre a interface web sem aviso. No iPhone ou iPad, depois ative-o em Ajustes → Geral → Sobre
  → Ajustes de Confiança de Certificados; no Android, instale-o em Configurações → Segurança → Criptografia e
  credenciais → Instalar um certificado → Certificado de CA. Até lá o navegador avisa uma vez que a página não é
  confiável. Quando o Mac recebe outro endereço, o VulKara cria um certificado novo da mesma autoridade, então nada
  precisa ser instalado de novo. O certificado só vale para endereços da sua rede local, nunca para outros sites.
- **Token de acesso**: uma chave aleatória criada na primeira vez que o acesso remoto é ativado. **Renovar token**
  cria uma nova na hora — os links antigos param de funcionar e os outros dispositivos precisam do novo link.

Um navegador mostra apenas as páginas para gerar e acompanhar — Texto, Imagem, Vídeo, Ilusão, Inpainting, Pose, LoRA,
Modelos, Histórico (ver, favoritar, excluir), Favoritos, Dicas, Mudanças. Em **Modelos** ele escolhe, busca (*Encontrar
modelos*, *Encontrar LoRAs*) e instala modelos e LoRAs de *Recomendados*, do Hugging Face e do Civitai; adicionar arquivos
do Mac, renomear, exportar e remover fica no Mac, assim como os modelos auxiliares. As demais páginas que pertencem ao
Mac ficam lá (Ajustes, Treinamento, Melhorar, Ampliar, Restaurar, Digitalizar, Revelar, Tela, Hardware, Registros, Licenças, Sobre): um
navegador não pode mudar ajustes, instalar runtimes, nem acessar nenhum arquivo do Mac além das imagens que lhe são
mostradas. Cada dispositivo mantém o próprio idioma, escolhido no navegador; o idioma do Mac não é alterado. No
navegador, **Compartilhar** abre o menu de compartilhamento do celular (WhatsApp, Signal, Telegram, Threema, Mail …)
e **Copiar imagem** também fica disponível, ambos só por HTTPS; com o HTTPS desativado os botões não aparecem.

Com o HTTPS desativado a conexão é HTTP sem criptografia; use-a então só em uma rede confiável. Se a URL não puder
ser aberta no dispositivo remoto, permita conexões de entrada para o VulKara no macOS (Ajustes do Sistema → Rede →
Firewall).

### API para outros apps

Outros apps deste Mac podem criar imagens pelo VulKara, por exemplo o okAI-helper. Para isso o VulKara oferece o formato de imagens da OpenAI (só texto para imagem) em um pequeno servidor próprio. Ela vem desligada.

![Ajustes → API para outros apps](../screenshots/pt-BR/settings_api.jpg)

- **Permitir a API**: liga a API; a linha abaixo mostra *Ativa*.
- **Porta**: 8788 por padrão. Se estiver ocupada, usa-se a próxima livre; o endereço mostra a porta realmente usada.
- **Permitir também outros dispositivos da rede**: desligado por padrão, então só este Mac alcança a API (127.0.0.1). Ligado, outros dispositivos da sua rede também alcançam. O selo (!) avisa: a API usa http simples, então o token e os prompts atravessam a rede sem criptografia. Ligue só em uma rede em que você confia.
- **Endereço para o outro app**: `http://127.0.0.1:8788/v1`; com a chave de rede ligada, mais um endereço para cada rede em que o Mac está. O ícone de copiar ao lado de um endereço o copia.
- **Token da API**: uma chave aleatória criada na primeira vez que você liga a API. O outro app a envia como `Authorization: Bearer <token>`; não há outro caminho. **Renovar token** cria um novo na hora; o antigo deixa de valer. O ícone de copiar ao lado do token o copia.

Teste no Terminal (coloque seu token no lugar de `<token>`); ele lista os modelos que a API pode usar:

```
curl -H "Authorization: Bearer <token>" http://127.0.0.1:8788/v1/models
```

| Código | Significado |
| --- | --- |
| 400 | A requisição está errada: um campo é inválido ou falta, o JSON está quebrado, o tamanho não é um dos do modelo, ou as regras de conteúdo recusaram o prompt ou o resultado. |
| 401 | O token falta ou está errado. |
| 404 | O modelo é desconhecido, não está instalado ou não é de texto para imagem, ou o endereço não existe. |
| 413 | A requisição é maior que 64 KB. |
| 422 | O modelo precisa de mais memória do que este Mac tem. |
| 503 | O VulKara está ocupado (uma atualização, um treino, uma instalação, uma exportação ou uma descrição de imagem); tente de novo mais tarde. Também quando a imagem foi cancelada no VulKara. No máximo 2 requisições são atendidas ao mesmo tempo; uma terceira recebe esta mesma resposta. |
| 500 | A imagem falhou por outro motivo; a mensagem diz qual. |

Imagens feitas pela API mostram *via API* no Histórico. Nada é enviado para a internet.

### Privacidade

![Ajustes → Privacidade](../screenshots/pt-BR/settings_privacy.jpg)

Prompts, imagens e caminhos nunca saem do Mac, a não ser que você ligue a [API para outros apps](#api-para-outros-apps) para sua rede, e os relatórios de uso das bibliotecas (Hugging Face, diffusers,
transformers) ficam desativados.

O que o VulKara baixa da internet, e quando: **Hugging Face** e **Civitai** quando você procura, instala ou atualiza um
modelo, uma LoRA ou um modelo auxiliar (Civitai também para a busca pelo checksum abaixo, se estiver ligada); **GitHub**
para a verificação de atualizações do app (a cada 15 minutos) e dos seus ambientes (diária) e para downloads como uv, ComfyUI e os modelos de
rosto do Restaurar; **PyPI** quando um ambiente é instalado ou atualizado. Cada um deles vê o endereço IP do Mac e o que
é baixado; nenhum prompt, imagem ou caminho é enviado, e o VulKara não tem telemetria.

As páginas do app só veem imagens nas pastas do próprio VulKara (imagens, modelos, LoRAs), as imagens do histórico e as
que você mesmo entregou a ele, escolhidas em um diálogo ou soltas em um campo. As outras imagens do Mac ficam fora de
alcance, inclusive para código que possa ser contrabandeado para uma página. Uma imagem já usada continua disponível;
uma que nunca foi escolhida mostra a mensagem *não foi entregue ao app: escolha-a de novo*.

- **Procurar arquivos no Civitai pelo checksum**: desativado por padrão. Ativado, modelos e LoRAs sem origem conhecida
  (importados do disco) são procurados no Civitai pelo SHA-256: as palavras-gatilho, uma imagem de prévia e a licença na
  página Licenças. Só o checksum é enviado, mas ele informa ao Civitai quais arquivos estão neste Mac. Desativado,
  indique você mesmo a página desse arquivo na página Licenças.
- **Informações das fotos reveladas** (sem ajuste): todas as informações da câmera, inclusive a localização GPS, ficam nas fotos exportadas do Revelar. Se não devem ir junto, remova-as antes de compartilhar a foto. Os originais nunca são alterados.
- **Pré-visualizações de modelos e LoRAs** (sem ajuste): a cada início o VulKara busca as pré-visualizações que faltam no lugar de onde o modelo ou a LoRA veio (Civitai, ou Hugging Face: uma imagem do repositório ou do seu cartão de modelo); nenhum outro servidor é consultado, e uma fonte sem imagem não é consultada de novo. Imagens de cartões de modelo passam antes pelo filtro de conteúdo.
- **Procurar atualizações do app a cada 15 minutos e dos runtimes uma vez por dia**: ativado por padrão; veja
  [Verificação de atualizações](#verificação-de-atualizações). Desativado, **Verificar agora** continua consultando quando você quiser.
- **Procurar uma vez por dia versões mais novas dos modelos instalados**: ligado por padrão; veja
  [Atualizações](#atualizações). Pergunta ao Hugging Face pelo repositório e ao Civitai pelo ID de cada modelo
  instalado de lá: eles veem quais modelos você tem, nada mais é enviado (nem checksums, nem nomes de arquivo). O token
  do Hugging Face só vai junto quando um repositório recusa a requisição sem ele.
- **Procurar uma vez por semana modelos recém-publicados**: desligado por padrão; veja [Radar](#radar). Lê as listas
  públicas do Hugging Face, do Civitai e do GitHub (mflux); nada sobre você ou seus modelos é enviado. **Verificar**
  num cartão pergunta ao Hugging Face por esse modelo.
- **Cache de prompts**: prompts já codificados ficam guardados neste Mac (no máximo 2 GB, os usados há mais tempo saem
  primeiro), então um prompt usado de novo não precisa do codificador de texto, também depois de reiniciar (Diffusers
  e os modelos MLX que em Macs pequenos carregam o codificador de texto só para prompts novos). A linha mostra o
  tamanho; **Esvaziar** apaga o cache.

### Tokens de acesso

Tokens para o **Hugging Face** (modelos com uma licença a aceitar, como FLUX.1 dev e SD 3.5) e o **Civitai**
(downloads que exigem uma conta). Eles são armazenados de forma criptografada nas Chaves do macOS. Um token armazenado
nunca é mostrado de novo; ele só pode ser substituído ou removido. Um link de download do Civitai copiado com
`?token=…` pode ser colado sem problema: o VulKara tira o token antes de o link ser usado, mostrado ou guardado.

Todos os ajustes são mantidos entre reinicializações.

## 20. Hardware, Registros, Novidades, Licenças, Sobre

![Hardware](../screenshots/pt-BR/hardware.jpg)

- **Hardware**: este Mac como os motores o veem. O chip com seus núcleos de desempenho e de eficiência, a memória
  unificada e a parte dela que o Metal deixa um processo usar (o orçamento da GPU, cerca de três quartos), os núcleos
  da GPU, um **monitor de recursos** (a memória que o VulKara e seus motores ocupam, o que o sistema usa, a CPU e a GPU como o driver dela informa, o swap no SSD, a cada dois segundos),
  os caches do streaming do SSD com o espaço livre no disco deles e os **limites de segurança** de Ajustes → Motor:
  memória mantida livre, streaming do SSD, cache de passos, runtime preferido. **Copiar informações** coloca tudo isso na
  área de transferência, para um relatório de bug.
  **Benchmark** mede um modelo neste Mac: escolha o modelo, um tamanho (o dele, 512, 768 ou 1024 px) e de uma a três
  imagens, depois **Medir**. As imagens passam pela fila com os passos, a orientação e o sampler do modelo e o mesmo
  prompt e a mesma seed para todos os modelos; a primeira também carrega o modelo. **Prompt novo por imagem** adiciona um número ao prompt de cada imagem, para que
  cada uma codifique seu prompt como um prompt alterado; sem isso, as imagens depois da primeira pegam o prompt
  codificado do cache. A tabela mostra os segundos por
  passo, a imagem inteira (a primeira com o carregamento), a memória máxima do VulKara com seus motores (como o macOS a
  conta, com o que a GPU ocupa) e do sistema e o swap que a
  imagem adicionou (destacado a partir de 0,5 GB: a memória ficou curta e cada passo fica mais lento), e numa coluna própria as
  etapas pelas quais o motor passou (troca para Diffusers, preparação do streaming do SSD, quantização, carregamento,
  geração), cada uma com seu tempo; uma porcentagem que sobe fica numa só linha. *Bits* mostra em que tamanho cada parte
  do modelo rodou (transformer 8 bits, codificador de texto 4 bits, um tipo GGUF como Q8_0, em streaming do SSD). Os
  selos (i) dizem os limites: o MLX conta a maior parte do carregamento em *Gerando*, o Diffusers só cita as partes do
  plano de memória. Também aparece o que precisou ser lido de novo enquanto a imagem era feita: em *Memória*, quanto o
  Mac leu dos discos e de volta do swap, e entre as etapas o tempo em que os passos esperaram blocos de um modelo em
  streaming do SSD. *Motor no máximo* é o pico do próprio motor para a imagem (como o macOS o conta para os processos dele) ao lado do que o plano de memória esperava (*previsto*); mais de 0,5 GB acima do plano é marcado. Antes de cada imagem os motores comparam o plano com a memória livre naquele momento: o MLX decodifica a imagem em blocos menores quando ela não caberia de uma vez (sem diferença visível), e uma imagem que ainda assim fica sem memória informa na tarefa quanto estava livre.
  Cada medição é um bloco próprio com tamanho e bits, tempo, memória e etapas lado a lado. **Parar**
  (ou Cancelar na barra de tarefas) para todas as imagens do benchmark; medições paradas saem da lista, pois não mediram
  nada por inteiro. **Copiar como tabela** coloca as medições na área de transferência como tabela
  Markdown com o chip e a memória dele. Cada medição indica a versão do app e o estado do código com que foi compilado
  (commit, + com mudanças não confirmadas, hora da compilação), assim medições de versões diferentes não se misturam. As
  imagens ficam no histórico.
  **Monitor** (menu do app VulKara → Monitor, ou o ícone do VulKara na barra de menus) abre uma janela pequena com o
  trabalho em andamento: modelo, tamanho, passos, progresso, segundos por passo, tempo restante e a memória do VulKara
  com seus motores (com a parte da GPU) comparada com o plano de memória do próprio trabalho, com o pico e o swap
  adicionado. No Mac em que as medições foram feitas (Mac mini M4, 16 GB) compara também o tempo por imagem e o pico
  com os números medidos do modelo (docs/MEASUREMENTS.md), só com os ajustes padrão. Verde fica abaixo, laranja mais de
  10 % acima, vermelho mais de 25 %; entre trabalhos nada é comparado. Abaixo: CPU e GPU deste Mac com os últimos
  minutos, memória, swap e o cache de streaming do SSD.

  ![Monitor](../screenshots/pt-BR/monitor.jpg)

- **Registros**: o que os motores e instaladores informam, cada linha com data e hora. Downloads concluídos mostram
  tamanho e velocidade. **Copiar tudo** copia as linhas desta sessão como estão. Cada início do VulKara grava um arquivo
  de registro próprio (`~/Library/Application Support/VulKara/logs/session-2026-10-11_14-02-37.log`, com a data e a
  hora do início); os últimos 10 são mantidos, e os mais antigos são apagados no próximo início. O arquivo de uma sessão
  para em 5 MB com uma nota; a página continua mostrando todas as linhas. O `vulkara.log` único de versões anteriores é
  dividido em arquivos de sessão uma vez.
- **Novidades**: o que mudou de versão para versão, as mais recentes primeiro; a versão instalada fica marcada. Os
  ícones pequenos na parte de baixo da navegação são, em duas linhas, Ajustes, Registros, Novidades, Licenças e Sobre.

  ![Novidades](../screenshots/pt-BR/changelog.jpg)

<table>
<tr>
<td><img src="../screenshots/pt-BR/licenses.jpg" alt="Licenças"></td>
<td><img src="../screenshots/pt-BR/about.jpg" alt="Sobre"></td>
</tr>
</table>

- **Licenças**: para cada modelo conhecido, a licença e se o modelo e suas imagens podem ser usados comercialmente
  (*Sim*, *Com condições*, *Não*), o software do app e dos runtimes, e a licença do VulKara.
  **Instalados** lista os modelos e LoRAs deste Mac. Os modelos da lista recebem a entrada correspondente. Para todos os
  outros, o app lê a licença de onde eles vieram: as permissões dos criadores no Civitai ou a licença no model card do
  Hugging Face. Um arquivo sem origem conhecida é procurado no Civitai pelo checksum, ou por uma pasta com o nome do
  repositório do Hugging Face (`owner_repo_SD1`). Se isso não encontrar nada, **Indicar a página** aceita um link do
  Civitai ou do Hugging Face. A licença do modelo base (por exemplo, CreativeML Open RAIL-M para o SD 1.5) é adicionada,
  e *Modelo* e *Imagens* mostram a mais restritiva das duas. O que foi lido fica guardado como `licence.json` na pasta
  do modelo: vai para a Lixeira com o modelo e volta com ele. **Verificar de novo** lê todas outra vez.
- **Sobre**: versão, este Mac pelo nome (por exemplo, *Mac mini (2024) · Apple M4 · 16 GB*) e o macOS, o que roda onde, as exigências de licença dos modelos e as medidas de conteúdo descritas
  abaixo.

### Relatar um problema

**Relatar um problema** no cabeçalho da página (ao lado dos botões da versão e do Discord) prepara um relatório para
uma issue no GitHub. Uma tarefa que falhou na barra de tarefas tem ao lado um botão **Relatar** que faz o mesmo, e as
páginas Registros e Sobre (*Licença e suporte*) abrem o mesmo diálogo. No acesso remoto pelo navegador o relatório não
é oferecido. Nada sai do Mac, a menos que você mesmo publique.

<table>
<tr>
<td width="50%"><img src="../screenshots/pt-BR/report_sessions.jpg" alt="Passo 1: descrição, tarefa e sessão"></td>
<td width="50%"><img src="../screenshots/pt-BR/report_log.jpg" alt="Passo 2: o relatório, verificado quanto a dados pessoais"></td>
</tr>
</table>

1. **Descreva.** **O que aconteceu e o que você esperava?** é o texto da issue; **Passos para reproduzir** (opcional)
   ajuda quem a ler. **Tarefa** aparece quando você abriu o diálogo a partir de uma tarefa que falhou: página, modelo,
   horário, tamanho, passos, seed e erro da tarefa, com a caixa **Anexar a tarefa que falhou**. Em **Registro** você
   escolhe uma das últimas 10 sessões: a partir de uma tarefa vem escolhida a sessão em que ela começou, senão a
   sessão anterior mais recente com erros, senão esta. Uma linha abaixo diz o que sempre é anexado: versão do
   VulKara, macOS, Mac (modelo, chip, memória), memória livre e swap, espaço livre no disco dos modelos, versões dos
   runtimes e as configurações que mudam uma tarefa. Sem pastas, sem chaves, sem prompts. **Cancelar** fecha,
   **Mostrar relatório** continua.
2. **Confira o relatório.** Ele é escrito em inglês, para uma issue pública: **What happened**, **Steps to
   reproduce**, **Environment** (VulKara, macOS e Mac; memória livre e swap; espaço livre no disco dos modelos; as
   versões instaladas de Diffusers, MLX e ComfyUI ou *not installed*; idioma, streaming por SSD, streaming do
   ComfyUI, cache de passos e *allow explicit*), **Failed job** (página, modelo com família e arquitetura, runtime,
   erro, tamanho, passos, guidance, sampler e schedule, seed, número de LoRAs, duração, quadros por segundo e
   resolução de um vídeo, início e fim; o prompt só como `**** (n characters)`) e o registro da sessão. Um resumo diz
   o que foi substituído por `****`: seu nome de usuário e sua pasta pessoal (mostrada como `~`), o nome do Mac, os
   nomes dos seus discos e pastas próprias, nomes de imagens e vídeos, prompts, legendas, notas, títulos, tokens e
   chaves, as queries de links, endereços de e-mail, IP e MAC e IDs, também na sua própria descrição e nos seus
   passos. Nomes de modelos e LoRAs, as pastas do próprio app, checksums e mensagens de erro ficam, porque mostram o
   que deu errado. Leia o relatório inteiro mesmo assim: uma issue é pública. **Voltar** retorna ao passo 1.
3. **Envie.** **Salvar como arquivo** coloca `VulKara-report-AAAA-MM-DD_HH-MM.txt` na pasta Downloads (um arquivo
   existente nunca é sobrescrito) e o mostra no Finder; ele contém o texto completo. **Copiar** coloca o relatório
   inteiro na área de transferência, para colar em qualquer lugar: as linhas mais recentes do registro que cabem em
   cerca de 60.000 caracteres, com um aviso de quantas linhas anteriores ficaram de fora. **Abrir no GitHub** abre
   uma nova issue com o título *Problem: …* (com uma tarefa com falha *Problem (modelo): …*, e o modelo na primeira linha) e a descrição, os passos, o ambiente e a tarefa já preenchidos, e coloca
   só o registro na área de transferência (as linhas mais recentes que cabem na issue junto com esse texto). O link é
   mantido curto (abaixo de cerca de 7.500 caracteres): textos longos são cortados ali, o texto completo está no
   arquivo salvo. A issue marca o lugar com **The log: press ⌘V here to paste it**: cole ali o registro com ⌘V ou anexe o arquivo salvo. Nada é enviado até você publicar a
   issue no GitHub (para isso você precisa de uma conta do GitHub).

**Salvar como arquivo** e **Abrir no GitHub** usam exatamente o relatório que foi mostrado. Se você mudar o texto,
escolha **Mostrar relatório** de novo; senão o diálogo avisa.

## 21. Regras de conteúdo

As licenças dos modelos proíbem, entre outras coisas, conteúdo sexual envolvendo menores e imagens íntimas de pessoas
reais sem o consentimento delas. O VulKara garante isso:

1. **Verificação do prompt**: um prompt que combina termos sexuais com termos para menores (em inglês e alemão,
   incluindo idades abaixo de 18) é recusado antes de qualquer cálculo.
2. **Pergunta de consentimento**: um prompt sexual combinado com uma imagem de entrada pergunta se as pessoas mostradas
   consentiram: **Sim, continuar** envia a tarefa, **Não, cancelar** a descarta.
3. **Verificação do resultado**: todo resultado é verificado antes de ser mostrado, e a verificação é fail-closed: um
   resultado que não pode ser verificado não é mostrado. Nudez junto com um provável menor é sempre bloqueada. Enquanto
   *Permitir nudez* estiver desativado, qualquer nudez é bloqueada. Um resultado bloqueado é apagado, e a tarefa diz
   por quê. Em vídeos, são verificados quadros por amostragem.
4. **Marcação de IA**: as imagens levam metadados XMP (`trainedAlgorithmicMedia`, ferramenta criadora *VulKara*,
   modelo), e os vídeos levam um comentário.

Os modelos de filtro (cerca de 330 MB cada) são baixados na primeira vez em que são necessários.

## 22. Onde ficam os dados

| O quê | Onde |
| --- | --- |
| Ajustes (incluindo as regras e predefinições próprias de Restaurar), posição da janela, entradas, pastas de trabalho do treinamento | `~/Library/Application Support/VulKara` |
| Tokens de acesso (criptografados) | `…/VulKara/tokens.json` |
| Resultados do radar e da verificação de atualizações, a lista de modelos base do Civitai e a cópia dos modelos recomendados para o radar | `…/VulKara/model-radar.json`, `…/VulKara/model-updates.json`, `…/VulKara/radar-enums.json`, `…/VulKara/curated_models.json` |
| Registros | `…/VulKara/logs/session-<date>_<time>.log`, um por início, os últimos 10 mantidos (no máximo 5 MB cada) |
| Histórico | `…/VulKara/history/entries.jsonl`, ou a pasta definida em Ajustes |
| Runtimes | `…/VulKara/runtimes`, ou a pasta definida em Ajustes |
| Modelos, LoRAs, modelos auxiliares, resultados | `~/VulKara/…`, ou as pastas definidas em Ajustes |
| Manifesto de um modelo ou LoRA, nome no app, licença, texto da página de origem | `model.json` / `lora.json`, `licence.json`, `info.json` na pasta dele; `*.json.bak` depois que a verificação única no início o alterou |
| Cache do streaming do SSD | `stream_cache` na pasta do modelo, ou uma pasta por modelo na pasta definida em Ajustes |

O histórico é um arquivo de texto com uma linha por tarefa; os favoritos ficam guardados nele. As imagens são arquivos
PNG normais e os vídeos, arquivos MP4, marcados como gerados por IA nos metadados.

## 23. Solução de problemas

| Problema | O que ajuda |
| --- | --- |
| *Nenhum runtime instalado ainda* | Ajustes → Runtimes → instale o Diffusers. |
| A instalação de um runtime falha | Veja em Registros. Confira a rede e use **Atualizar** para instalar de novo. As instalações são feitas uma depois da outra; espere uma instalação em andamento terminar. |
| Outra coisa dá errado | Registros → **Relatar um problema**: escolha a sessão, leia o registro (dados pessoais substituídos por `****`) e abra uma issue no GitHub com ele. |
| *Ainda não há nenhum modelo instalado para esta página* | Cada página precisa de um modelo adequado: Imagem para imagem precisa de um com img2img, Vídeo de um modelo Wan, Ilusão de SDXL ou SD 1.5. |
| Um download exige um token / uma licença | Ajustes → Tokens de acesso; aceite a licença na página do modelo no Hugging Face. |
| Muito lento, ou o Mac está usando swap | Use um modelo menor ou comprimido (4 bits), feche outros apps, ajuste *Memória mantida livre* ou ative o streaming do SSD. |
| Um resultado não é mostrado | A verificação de conteúdo o bloqueou; a tarefa diz por quê. Sem *Permitir nudez*, qualquer nudez é bloqueada. |
| A primeira tarefa de um tipo demora | O modelo é carregado na memória, e os modelos auxiliares (ControlNet, filtro, pose) são baixados na primeira vez. |
| Vídeo ou Ampliar não aparecem | Eles precisam do runtime ComfyUI. |
| A descrição da LoRA não aparece | A LoRA não tem página de origem conhecida, ou o Civitai exige um token para ela. |
| *The LoRA … does not fit this … model* | Ela foi feita para outro modelo ou outra sub-base (por ex., FLUX.2 [klein] 9B em vez de 4B). Escolha um modelo da família dela; a página Modelos mostra para qual ela é. |
| *Could not tell which model this LoRA was trained for* | O arquivo dela não cita nenhum tipo de modelo conhecido. Importe-a pela página dela no Civitai ou no Hugging Face, onde a origem informa o modelo base. |
| *… needs diffusers 0.41 or newer* (Qwen-Image 2.1) | Ajustes → Runtimes → **Atualizar** no runtime Diffusers. |
| *… does not fit into this Mac's memory; streaming it from the SSD needs … GB free disk space* | Libere espaço nesse disco ou escolha outra pasta de *Cache do streaming do SSD* em Ajustes. |
| *Only … GB of memory free for the planned … GB …: macOS moves other programs to the swap, the picture is usually as fast* | Outros apps ou outro motor ocupam alguns GB. Nada a fazer: a imagem continua igual de rápida, apps inativos vão para o swap (medido até 10 GB de falta num Mac de 24 GB; em 16 GB o aviso forte vem a partir de 4 GB). |
| *Only … GB of memory free for the planned … GB …: this picture may take many times longer* | Outros apps ou outro motor ocupam a memória. Feche-os ou espere o trabalho deles terminar e inicie a imagem de novo. |
| A etapa de IA de Restaurar é recusada | Um limite de segurança a parou (a tarefa diz qual): pinte o dano com mais precisão, aumente um pouco a *Alteração permitida* ou desative a verificação de rostos para uma foto sem rostos. |
| O macOS não abre o app na primeira vez | Ajustes do Sistema → Privacidade e Segurança → **Abrir Mesmo Assim** (só para builds que não foram notarizadas). |
