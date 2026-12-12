#!/usr/bin/env python3
"""Deterministic painted backdrop + independently art-directed desktop/mobile compositions."""
import argparse
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit
from PIL import Image, ImageColor, ImageDraw, ImageEnhance, ImageOps

SIZES = {'music': {'small': (128,128), 'mid': (512,512), 'big': (1024,1024)},
         'webtoon': {'small': (128,192), 'mid': (512,768), 'big': (1024,1536)}}
BANNERS = {'desktop': (1920,480), 'mobile': (768,960)}
ID = re.compile(r'[a-z0-9][a-z0-9_-]{0,70}\Z')

def bounded(value):
    value=float(value)
    if not 0<=value<=1: raise ValueError('Normalized value out of range')
    return value

def region(img, coords, minimum=.15):
    x,y,r,b=map(bounded,coords)
    if r-x<minimum or b-y<minimum: raise ValueError('Art crop too small')
    return img.crop(tuple(round(v*n) for v,n in zip((x,y,r,b),img.size*2)))

def source(root,key):
    rel=Path(key)
    if rel.is_absolute() or '..' in rel.parts: raise ValueError('Source must be within the publisher public root')
    src=(root/rel).resolve(strict=True)
    if not src.is_relative_to(root) or src.suffix.lower() not in ('.webp','.png','.jpg','.jpeg','.avif'):
        raise ValueError('Unapproved source still')
    with Image.open(src) as data:
        if getattr(data,'n_frames',1)!=1 or data.width*data.height>15_000_000: raise ValueError('Unsupported source size')
        return ImageOps.exif_transpose(data).convert('RGB')

def catalog_cover(img, size, trim_left=0):
    """Keep the visible art intact; trim only an explicitly verified source matte."""
    if type(trim_left) is not int or not 0 <= trim_left <= img.width // 8:
        raise ValueError('Invalid cover matte width')
    if trim_left:
        img = img.crop((trim_left, 0, img.width, img.height))
    return ImageOps.contain(img, size, Image.Resampling.LANCZOS)

def tone(ground, accent, f):
    return tuple(round(x+(y-x)*f) for x,y in zip(ground,accent))

def fade(t):
    t=min(1,max(0,t))
    return t*t*(3-2*t)

def backdrop(sz,ground,accent,kind):
    canvas=Image.new('RGB',(160,100))
    canvas.putdata([tone(ground,accent,.27*fade(1-((x/159-(.81 if kind=='desktop' else .78))**2*2.4+(y/99-.43)**2*2.1))) for y in range(100) for x in range(160)])
    return canvas.resize(sz,Image.Resampling.BICUBIC)

def scene(img,kind,row,ground,accent):
    sz=BANNERS[kind]
    desktop=kind=='desktop'
    fit_crop=row.get('desktopCrop' if desktop else 'mobileCrop',[0,0,1,1])
    if fit_crop == [0,0,1,1]:
        raise ValueError('An authored art crop is required for '+kind)
    cut=region(img,fit_crop)
    # Independent layouts: panoramic stage on desktop, protected middle belt on portrait mobile.
    stage=(960,520) if desktop else (570,790)
    anchor=(1040,-18) if desktop else (220,95)
    centre=row.get('desktopAnchor' if desktop else 'mobileAnchor', [.50,.42] if desktop else [.52,.43])
    centre=tuple(map(bounded,centre))
    plate=ImageOps.fit(cut,stage,Image.Resampling.LANCZOS,centering=centre)
    plate=ImageEnhance.Color(plate).enhance(.94)
    plate=ImageEnhance.Brightness(plate).enhance(.94 if desktop else .91)
    canvas=backdrop(sz,ground,accent,kind)
    mask=Image.new('L',(160,112))
    for y in range(112):
        for x in range(160):
            u,v=x/159,y/111
            fade_left=fade(u/(.40 if desktop else .34))
            fade_top=1 if desktop else fade(v/.20)
            fade_base=fade((1-v)/(.32 if desktop else .30))
            floor_dim=1-.16*fade((v-.57)/.40)
            mask.putpixel((x,y),int(255*fade_left*fade_top*fade_base*floor_dim))
    canvas.paste(plate,anchor,mask.resize(stage,Image.Resampling.BICUBIC))
    # A low-opacity vignette protects left-hand copy and the controls without baking text.
    shade=Image.new('L',(160,112))
    for y in range(112):
        for x in range(160):
            u,v=x/159,y/111
            left=(1-fade((u-.20)/.55))*(.22 if desktop else .36)
            bottom=fade((v-.63)/.37)*(.28 if desktop else .32)
            shade.putpixel((x,y),round(255*min(.63,left+bottom)))
    return Image.composite(Image.new('RGB',sz,ground),canvas,shade.resize(sz,Image.Resampling.BICUBIC))

def generate(args):
    config=json.loads(args.recipe.read_text())
    module=config['module']; origin=config['origin']; parsed=urlsplit(origin)
    if (config['schemaVersion']!=1 or module not in SIZES or parsed.scheme!='https'
        or parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment
        or parsed.port is not None or not parsed.hostname): raise ValueError('Invalid recipe origin')
    source_root=args.source_root.resolve(strict=True)
    out={}
    for row in config['items']:
        id=row['id']
        if id in out or not ID.fullmatch(id): raise ValueError('Invalid or repeated ID')
        if not isinstance(row['alt'],str) or not 1<=len(row['alt'])<=180: raise ValueError('Meaningful alt is required')
        if 'desktopCrop' not in row or 'mobileCrop' not in row: raise ValueError('Explicit desktop and mobile art direction required')
        ground=ImageColor.getrgb(row['palette']['ground']); accent=ImageColor.getrgb(row['palette']['accent'])
        art=source(source_root,row.get('art',row['master']))
        if 'artCrop' in row: art=region(art,row['artCrop'],.03)
        img=source(source_root,row['master'])
        spec={}
        def save(name, raster, focus):
            path=f'images/content-assets/{module}/{id}/{name}.webp'
            file=args.public_root/path; file.parent.mkdir(parents=True,exist_ok=True)
            temp=file.with_suffix('.tmp')
            raster.save(temp,'WEBP',quality=82 if 'banner' in name else 79,method=5)
            os.replace(temp,file)
            return {'url':origin+'/'+path,'width':raster.width,'height':raster.height,'alt':row.get('bannerAlt',row['alt']) if name.startswith('banner-') else row['alt'],'focalPoint':focus}
        for name,size in SIZES[module].items():
            spec[name]=save(name,catalog_cover(img,size,row.get('coverTrimLeft',0)),{'x':.5,'y':.5})
        spec['banner']={kind:save('banner-'+kind,scene(art,kind,row,ground,accent),{'x':.75 if kind=='desktop' else .73,'y':.5}) for kind in BANNERS}
        out[id]=spec
    args.manifest.parent.mkdir(parents=True,exist_ok=True)
    tmp=args.manifest.with_suffix('.tmp')
    tmp.write_text(json.dumps({'schemaVersion':1,'items':out},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    os.replace(tmp,args.manifest)
    print(f'{module}: {len(out)} art-directed sets; {5*len(out)} WebP files')
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for key in ['recipe','source-root','public-root','manifest']: p.add_argument('--'+key,type=Path,required=True)
    generate(p.parse_args())
