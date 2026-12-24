import sys, io, os
from PIL import Image, ImageOps, ImageCms
def process(src, slug):
    im = Image.open(src); im = ImageOps.exif_transpose(im)
    icc = im.info.get('icc_profile')
    if icc:
        try:
            im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile('sRGB'), outputMode='RGB')
        except Exception as e:
            print('icc skip', e); im = im.convert('RGB')
    else:
        im = im.convert('RGB')
    w, h = im.size
    tw = round(h * 9 / 16)
    if w > tw:
        x = (w - tw) // 2; im = im.crop((x, 0, x + tw, h))
    elif w < tw:
        th = round(w * 16 / 9); y = (h - th) // 2; im = im.crop((0, y, w, y + th))
    im = im.resize((900, 1600), Image.LANCZOS)
    im.save(f'{slug}.webp', 'WEBP', quality=78, method=6)
    print(slug, os.path.getsize(f'{slug}.webp'))
if __name__ == '__main__':
    process(sys.argv[1], sys.argv[2])
