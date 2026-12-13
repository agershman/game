const sharp=require('sharp');
for(let id=0;id<4;id++)sharp('public/pony'+id+'.webp').extract({left:171,top:11,width:138,height:138}).webp({quality:95}).toFile('public/icon'+id+'.webp');
