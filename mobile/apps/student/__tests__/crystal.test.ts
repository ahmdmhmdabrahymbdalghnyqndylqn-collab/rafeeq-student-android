import {nightStyle} from '../lib/appearance';
import {pearlGlass,palette} from '../components/AppSurface';
it('uses a dark gradient under light message text',()=>{
 const glass=nightStyle(pearlGlass);
 expect(glass.experimental_backgroundImage).not.toEqual(pearlGlass.experimental_backgroundImage);
 expect(glass.experimental_backgroundImage).toContain('#012043');
 const luminance=(hex:string)=>[1,3,5].reduce((sum,start,index)=>{
   const channel=parseInt(hex.slice(start,start+2),16)/255;
   return sum+[.2126,.7152,.0722][index]*(channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4);
 },0);
 const ink=nightStyle({color:palette.ink}).color;
 for(const stop of String(glass.experimental_backgroundImage).match(/#[a-f0-9]{6}/ig)??[]){
    expect((luminance(ink)+.05)/(luminance(stop)+.05)).toBeGreaterThan(4.5);
 }
});
