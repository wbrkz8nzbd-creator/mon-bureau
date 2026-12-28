import sys
from pptx import Presentation
from pptx.util import Pt
def make(p, slides):
    d=Presentation()
    for t,ls in slides:
        s=d.slides.add_slide(d.slide_layouts[1]); s.shapes.title.text=t; tf=s.placeholders[1].text_frame; tf.text=ls[0]
        for l in ls[1:]: tf.add_paragraph().text=l
        q=tf.add_paragraph(); a=q.add_run(); a.text="Tarif & durée : "; b=q.add_run(); b.text="100 euros"; b.font.bold=True; c=q.add_run(); c.text=" par jour"
    d.save(p)
if sys.argv[1]=='make':
    make('/tmp/a0.pptx',[('Un',['alpha beta gamma']),('Deux',['ligne\vcoupée ici'])])
    make('/tmp/b0.pptx',[('Autre',['alpha beta gamma'])])
    d=Presentation('/tmp/a0.pptx'); d.slides[0].placeholders[1].text_frame.paragraphs[1].runs[1].text='150 euros'; d.slides[0].placeholders[1].text_frame.paragraphs[0].runs[0].text='alpha <delta> gamma'; d.save('/tmp/a1.pptx')
else:
    d=Presentation('/tmp/b1.pptx')
    for p in d.slides[0].placeholders[1].text_frame.paragraphs: print([(r.text,r.font.bold) for r in p.runs])
