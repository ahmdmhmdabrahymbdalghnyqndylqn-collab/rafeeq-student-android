"""Build searchable page records from the existing public library. Never execute PDF content."""
from pathlib import Path
import json,os,fitz,hashlib,subprocess,re,sys,concurrent.futures as cf
books=json.load(open('public/library-catalog.json'))
digests=json.load(open('scripts/library-digests.json'))
def read_page(pair):
    src,n=pair
    with fitz.open(src) as pdf:
        page=pdf[n-1]
        text=page.get_text()
        if len(text.strip())<100:
            k=min(1280/page.rect.height,1280/page.rect.width)
            pix=page.get_pixmap(matrix=fitz.Matrix(k,k),colorspace=fitz.csGRAY)
            text=subprocess.check_output(['tesseract','stdin','stdout','-l','eng' if src in ('27.pdf','35.pdf','45.pdf') else 'ara','--psm','6'],input=pix.tobytes('pgm'),stderr=subprocess.DEVNULL,timeout=50,env={**os.environ,'OMP_THREAD_LIMIT':'1'}).decode()
        return clean(text)
def clean(text):
    lines=[l.strip() for l in text.splitlines() if not re.search(r'https?://|تل[يج]|تحميل كتب|7758|تليجرام|telegram|t\.me/',l,re.I)]
    return re.sub(r'\s+',' ',' '.join(lines))[:4000].strip()
def output(b,pages):
    path=Path('textbooks');path.mkdir(exist_ok=True)
    rec={'id':b['id'],'subject':b['subject'],'title':b['title'],'pages':pages}
    (path/('%s.json'%b['id'])).write_text(json.dumps(rec,ensure_ascii=False))
    print(b['id'],sum(len(s)>=70 for s in pages),len(pages),flush=True)
if __name__=='__main__':
    groups=[[] for _ in range(16)]
    for b in sorted(books,key=lambda b:-b['pages']):
        min(groups,key=lambda x:sum(v['pages'] for v in x)).append(b)
    with cf.ProcessPoolExecutor(max_workers=4) as pool:
        for b in groups[int(sys.argv[1])]:
            i=b['id'];src=str(i)+'.pdf'
            subprocess.run(['curl','-fsSL','--retry','4','--max-time','240','https://github.com/ahmdmhmdabrahymbdalghnyqndylqn-collab/rafeeq-student-android/releases/download/library-2027/book-%03d.pdf'%i,'-o',src],check=True)
            assert hashlib.sha256(Path(src).read_bytes()).hexdigest()==digests[str(i)]
            with fitz.open(src) as doc: assert len(doc)==b['pages']
            output(b,list(pool.map(read_page,[(src,j) for j in range(1,b['pages']+1)])))
