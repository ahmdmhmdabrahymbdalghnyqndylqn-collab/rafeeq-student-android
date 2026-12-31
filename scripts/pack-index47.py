"""Check per-page coverage, drop OCR noise and number chapter headers for fast lookup."""
from pathlib import Path
import json,re
base=Path('worker/textbooks')
books=json.load(open('public/library-catalog.json'))
report=[]
for book in books:
    p=base/(str(book['id'])+'.json')
    doc=json.load(p.open())
    assert doc['subject']==book['subject'] and doc['id']==book['id'] and doc['title']==book['title']
    assert len(doc['pages'])==book['pages']
    headings=[]
    for i,line in enumerate(doc['pages']):
        line=re.sub(r'[\u200e\u200f\u202a-\u202e\ufeff]','',line)
        line=re.sub(r'\s+',' ',line).strip()
        if len(re.findall(r'[a-zA-Zء-ي]',line))<35:line=''
        doc['pages'][i]=line
        header=re.sub('[\u064b-\u065fـ]','',line[:260]).translate(str.maketrans('أإآ٠١٢٣٤٥٦٧٨٩','ااا0123456789'))
        headings.append(header if re.search('فصل|وحد|درس|باب',header) else '')
    doc['headings']=headings
    p.write_text(json.dumps(doc,ensure_ascii=False,separators=(',',':')))
    valid=sum(len(t)>=75 for t in doc['pages'])
    assert valid>0,book['id']
    report.append(dict(book_id=doc['id'],pages=valid,total=len(doc['pages'])))
print(len(report),'books;',sum(b['pages'] for b in report),'readable pages out of',sum(b['total'] for b in report))
(base/'coverage.json').write_text(json.dumps(report))
