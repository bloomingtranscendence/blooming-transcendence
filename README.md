
Blooming Transcendence — Expo App (Joseph)

This project includes:
- Multi-theme habit-to-plant growth system (zen, fantasy, modern)
- Evolution stages from seed to mature tree (points-based)
- Humorous, randomized reminder messages to keep engagement high
- Expo/EAS build config for automated Android builds

Quick start:
1) unzip and cd into this folder
2) npm install
3) npx expo start
4) Open in Expo Go on Android to test (add your Lottie JSONs into assets/lottie/)

To build a production AAB via EAS:
- Install eas-cli and run: eas login
- Configure credentials: eas build --platform android --profile production
- Add EXPO_TOKEN to GitHub repository secrets if using CI (workflow included).

Notes:
- Lottie animation files are not included. Place your chosen JSON files in assets/lottie/ per README.
- Messages are in data/messages.json and evolution thresholds in data/evolution.json
