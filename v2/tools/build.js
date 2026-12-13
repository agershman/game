const esbuild=require("esbuild");
esbuild.buildSync({
  entryPoints:['src/arena.js'],bundle:true,minify:true,
  platform:'browser',target:'chrome70',format:'iife',globalName:'Arena3D',
  outfile:'public/arena.js',legalComments:'inline'
});
