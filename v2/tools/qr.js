// Bundle Kazuhiko Arase's MIT QRCode for JavaScript for offline browser use.
const fs=require("node:fs");
let out="var QRCode=(function(){const modules={},cache={};function require(name){ if(!cache[name]){const mod=cache[name]={exports:{}};modules[name](require,mod);}return cache[name].exports;}\n";
for(const f of fs.readdirSync("host/qr").filter(f=>f.endsWith(".js")))out+="modules['./"+f.slice(0,-3)+"']=function(require,module){\n"+fs.readFileSync("host/qr/"+f,"utf8")+"\n};\n";
fs.writeFileSync('public/qr.js',out+"return require('./index');})();\n");
