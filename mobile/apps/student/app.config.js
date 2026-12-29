require('./plugins/assertPublicConfig')(process.env);
// Optional Firebase config is supplied securely at build time; no service-account key belongs in the APK.
module.exports=({config})=>({...config,android:{...config.android,googleServicesFile:process.env.RAFEEQ_GOOGLE_SERVICES_FILE||'./google-services.json'},extra:{...config.extra,eas:{...config.extra?.eas,projectId:process.env.EXPO_PUBLIC_RAFEEQ_EXPO_PROJECT_ID||config.extra?.eas?.projectId}}});
