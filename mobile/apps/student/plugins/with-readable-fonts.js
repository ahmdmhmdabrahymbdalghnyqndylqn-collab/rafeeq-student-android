const {withDangerousMod}=require('expo/config-plugins');
const fs=require('node:fs');
const path=require('node:path');
// Android React Native loads custom families directly from assets/fonts.
module.exports=function withRafeeqFonts(config){
 return withDangerousMod(config,['android',async config=>{
  const source=path.join(config.modRequest.projectRoot,'assets','fonts');
  const dest=path.join(config.modRequest.platformProjectRoot,'app','src','main','assets','fonts');
  fs.mkdirSync(dest,{recursive:true});
  for(const name of ['IBMPlexSansArabic-Regular.ttf','IBMPlexSansArabic-Medium.ttf','IBMPlexSansArabic-SemiBold.ttf','OFL.txt']){
   fs.copyFileSync(path.join(source,name),path.join(dest,name));
  }
  return config;
 }]);
};
