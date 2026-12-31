"""Two answer manuals have a solid black overlay in the PDF composite.
Use the original scan in its displayed orientation; retain page numbers."""
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
import subprocess,json,hashlib,os,fitz
from PIL import Image
def recognize(arg):
    book,index=arg
    with fitz.open(str(book)+'.pdf') as d:
        p=d[index]
        images=p.get_images()
        if not images:return ''
        pix=fitz.Pixmap(d,images[0][0])
        im=Image.frombytes('RGB',(pix.width,pix.height),pix.samples).convert('L')
        if im.width>im.height:im=im.transpose(Image.Transpose.ROTATE_90)
        return subprocess.check_output(['tesseract','stdin','stdout','-l','ara','--psm','6'],input=('P5\n%d %d\n255\n'%im.size).encode()+im.tobytes(),env={**os.environ,'OMP_THREAD_LIMIT':'1'},stderr=subprocess.DEVNULL).decode()
if __name__=='__main__':
    digests=json.load(open('scripts/library-digests.json'))
    with ProcessPoolExecutor(max_workers=4) as pool:
        for i in (2,4):
            path=Path('worker/textbooks/%d.json'%i)
            doc=json.loads(path.read_text())
            pdf=Path(str(i)+'.pdf')
            subprocess.run(['curl','-fsSL','--retry','3','https://github.com/ahmdmhmdabrahymbdalghnyqndylqn-collab/rafeeq-student-android/releases/download/library-2027/book-%03d.pdf'%i,'-o',str(pdf)],check=True)
            assert hashlib.sha256(pdf.read_bytes()).hexdigest()==digests[str(i)]
            doc['pages']=list(pool.map(recognize,[(i,j) for j in range(len(doc['pages']))]))
            path.write_text(json.dumps(doc,ensure_ascii=False))
