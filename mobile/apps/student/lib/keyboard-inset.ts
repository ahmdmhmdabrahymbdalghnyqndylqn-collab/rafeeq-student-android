// Compare the actual root bottom with the keyboard top, not its full height:
 // Android may already have resized the root. Never double-shrink the screen.
export function keyboardInset(rootY:number,rootHeight:number,keyboardTop:number):number{
 if(![rootY,rootHeight,keyboardTop].every(Number.isFinite))return 0;
 return Math.max(0,Math.min(Math.max(0,rootHeight-96),Math.ceil(rootY+rootHeight-keyboardTop)));
}
