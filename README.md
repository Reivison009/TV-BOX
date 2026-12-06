# NOVA TV Launcher

Interface web do NOVA TV Launcher, criada para funcionar em uma TV Box Android com navegação por controle remoto.

## Estrutura

- `index.html`: estrutura das telas.
- `css/style.css`: visual e layout responsivo.
- `js/app.js`: navegação, aplicativos Android e informações do dispositivo.
- `version.json`: versão publicada da interface.

## Publicação pelo GitHub Pages

No repositório, abra **Settings → Pages**. Em **Build and deployment**, selecione **Deploy from a branch**, escolha a branch **main** e a pasta **/(root)**, depois salve.

Quando o GitHub Pages terminar a publicação, o endereço será:

https://reivison009.github.io/TV-BOX/

## Integração Android

A interface consulta a ponte Java exposta pelo aplicativo Android:

- `Android.getApps()`
- `Android.launchApp(packageName, activityName)`
- `Android.getDeviceInfo()`

A interface aberta em um navegador comum não consegue listar nem iniciar aplicativos instalados. Essas funções só ficam disponíveis dentro do aplicativo Android que fornece a ponte Java.

## Atualizações

Edite os arquivos deste repositório e envie um commit. O GitHub Pages publica a nova interface após o processamento. A TV Box ainda precisa estar configurada para carregar este endereço e atualizar sua cópia local; essa integração no APK é uma etapa separada.
