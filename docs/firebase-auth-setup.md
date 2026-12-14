# Configuration Firebase Authentication

SmartPick prend en charge la connexion avec Google, GitHub et e-mail/mot de passe. Vercel héberge l'application, mais n'est pas un fournisseur de connexion Firebase.

## Configuration Firebase

Dans la console Firebase du projet `genial-tempo-0pnh2` :

1. Ouvrir **Authentication > Sign-in method**.
2. Activer **Email/Password**.
3. Activer **Google** et choisir l'adresse d'assistance du projet.
4. Activer **GitHub**. Créer une OAuth App GitHub, puis saisir son Client ID et son Client Secret dans la configuration du fournisseur Firebase.
5. Dans **Authentication > Settings > Authorized domains**, ajouter `predictmaster-a.vercel.app`. Ajouter aussi tout domaine personnalisé ou domaine de prévisualisation Vercel réellement utilisé.

## Callback GitHub

Dans la configuration de l'OAuth App GitHub, saisir cette URL comme **Authorization callback URL** :

```text
https://genial-tempo-0pnh2.firebaseapp.com/__/auth/handler
```

Le Client ID et le Client Secret doivent être renseignés dans Firebase, pas dans le code client.

## Google Sheets

La connexion Google ordinaire ne demande que l'authentification. Les autorisations Google Sheets et Drive sont demandées séparément, uniquement lorsque l'utilisateur lance une synchronisation Sheets.

## Dépannage

- `auth/unauthorized-domain` : ajouter le domaine exact utilisé par le navigateur dans les domaines autorisés Firebase.
- `auth/operation-not-allowed` : activer le fournisseur indiqué dans Firebase Authentication.
- Popup bloquée : autoriser les fenêtres contextuelles pour le site.
- Vercel : se connecter à Vercel gère le déploiement du projet; cela ne connecte pas un utilisateur à SmartPick.
