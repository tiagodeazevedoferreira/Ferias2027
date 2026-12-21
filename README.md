# Ferias2027

Aplicativo PWA compartilhado para organizar a viagem em família a Porto Seguro, de 06 a 14 de janeiro de 2027.

## Funcionalidades
- Roteiro de 9 dias baseado no planejamento da viagem.
- Marcar e desmarcar destinos visitados.
- Edição compartilhada dos dias do roteiro.
- Controle de despesas por categoria e saldo em relação ao orçamento estimado.
- Registro de propostas de mudança de roteiro, com aprovação explícita antes de aplicar.
- Atalhos para pesquisa de clima, maré e condições de acesso.
- Distâncias de referência e abertura de rotas atualizadas no Google Maps.
- PWA instalável, com cache do aplicativo e persistência offline do Firestore.

## Tecnologias
React, TypeScript, Vite, Firebase Authentication, Cloud Firestore e GitHub Pages.

## Desenvolvimento local
1. Instale Node.js 22 ou superior.
2. Clone o repositório e execute `npm install`.
3. Copie `.env.example` para `.env.local`.
4. Preencha as variáveis com a configuração do aplicativo Web Firebase.
5. Execute `npm run dev`.

## Publicação no GitHub Pages
O workflow `.github/workflows/deploy.yml` faz o build e publica a aplicação automaticamente a cada push na branch `main`.

No GitHub, abra **Settings → Secrets and variables → Actions → New repository secret** e cadastre:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

Depois, em **Settings → Pages**, selecione **GitHub Actions** como fonte de publicação. O endereço esperado será `https://tiagodeazevedoferreira.github.io/Ferias2027/`.

No Firebase Authentication, adicione `tiagodeazevedoferreira.github.io` aos domínios autorizados.

## Firebase
O cliente usa a configuração pública do aplicativo Web. Não inclua senhas, arquivos de service account ou credenciais administrativas no repositório. O acesso aos dados depende das regras do Firestore e dos dois usuários cadastrados no Firebase Authentication.

## Dados e uso offline
O Firestore usa cache persistente no navegador e mantém gravações pendentes para sincronizar quando a conexão voltar. Para melhor resultado, abra o aplicativo online ao menos uma vez em cada celular antes de sair. Alterações no mesmo dia do roteiro feitas simultaneamente podem se sobrepor; confira o conteúdo após sincronização quando ambos editarem o mesmo dia.
