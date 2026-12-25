// The compiler supplies a data-only pack. The active page is preserved unless explicitly selected.
if (pack.pageId) {
  const target = await figma.getNodeByIdAsync(pack.pageId);
  if (target?.type !== "PAGE") throw Error("Unknown page");
  await figma.setCurrentPageAsync(target);
}
const page = figma.currentPage;
const fonts = new Map();
const seen = new Map();
function scan(n) {
  if (n.type === "TEXT") fonts.set(JSON.stringify(n.font), n.font);
  if (n.type === "ART") seen.set(n.asset, (seen.get(n.asset) || 0) + 1);
  for (const c of n.children || []) scan(c);
}
pack.parts.forEach(scan);
await Promise.all([...fonts.values()].map(f => figma.loadFontAsync(f)));
const masters = new Map();
function paints(value) {
  if (Array.isArray(value)) return value.map(paints);
  if (!value || typeof value !== "object") return value;
  if (value.hex) {
    const color = figma.util.rgb(value.hex);
    return value.a === undefined ? color : {...color, a:value.a};
  }
  const result = {};
  for (const k of Object.keys(value)) result[k] = paints(value[k]);
  return result;
}
function illustration(s, parent) {
  const svg = pack.art[s.asset];
  if (!svg) throw Error("Missing art " + s.asset);
  const master = masters.get(s.asset);
  let n;
  if (master) {
    n = master.createInstance();
  } else {
    const v = figma.createNodeFromSvg(svg);
    v.clipsContent = false;
    if (seen.get(s.asset) > 1) {
      n = figma.createComponent();
      n.resize(v.width,v.height);
      n.fills = [];
      n.clipsContent = false;
      n.appendChild(v);
      v.x = v.y = 0;
      v.name = s.asset;
      masters.set(s.asset,n);
    } else n = v;
  }
  parent.appendChild(n);
  if (s.width && s.height) {
    const factor = Math.min(s.width/n.width, s.height/n.height);
    if (Math.abs(factor-1) > 0.0001) n.rescale(factor);
  }
  return n;
}
function draw(s, parent) {
  let n;
  if (s.type === "ART") {
    n = illustration(s,parent);
  } else {
    if (s.type === "TEXT") {
      n = figma.createText();
      n.fontName = s.font;
      n.fontSize = s.size;
      n.characters = s.text;
      if (s.edited) {
        if (n.width > s.fit) n.fontSize = s.size * s.fit/n.width;
      } else n.letterSpacing = {value:(s.fit-n.width)/Math.max(1,s.text.length),unit:"PIXELS"};
    } else if (s.type === "FRAME") {
      n = figma.createFrame();
      n.clipsContent = false;
    } else if (s.type === "RECTANGLE") n = figma.createRectangle();
    else if (s.type === "ROW") {
      n = figma.createAutoLayout("HORIZONTAL");
      n.itemSpacing = s.itemSpacing || 0;
    } else throw Error("Unexpected node type " + s.type);
    parent.appendChild(n);
    if (s.width && s.height) n.resize(s.width,s.height);
    for (const k of ["fills","strokes","effects","strokeAlign","strokeWeight","strokeJoin","cornerRadius"]) {
      if (s[k] !== undefined) n[k] = paints(s[k]);
    }
  }
  n.name = s.text || s.name;
  if (s.opacity !== undefined) n.opacity = s.opacity;
  if (parent.layoutMode === "NONE") {
    n.x = s.center ? s.center[0]-n.width/2 : (s.x || 0) + (s.swapped ? (s.width-n.width)/2 : 0);
    n.y = s.center ? s.center[1]-n.height/2 : (s.y || 0) + (s.swapped ? (s.height-n.height)/2 : 0);
  }
  if (s.rotation) n.rotation = s.rotation;
  for (const c of s.children || []) draw(c,n);
  return n;
}
const right = page.children.reduce((x,n)=>Math.max(x,n.x+n.width),0);
const frame = figma.createFrame();
frame.name = pack.name;
frame.fills = [];
frame.clipsContent = false;
frame.x = right + 160;
frame.y = 100;
try {
  const parts = pack.parts.map(s=>draw(s,frame));
  const x = Math.min(...parts.map(n=>n.x)), y = Math.min(...parts.map(n=>n.y));
  for (const n of parts) { n.x -= x; n.y -= y; }
  frame.resize(Math.max(...parts.map(n=>n.x+n.width)),Math.max(...parts.map(n=>n.y+n.height)));
  const all = frame.findAll(()=>true);
  const labels = all.filter(n=>n.type==="TEXT");
  return {id:frame.id, createdNodeIds:[frame.id,...all.map(n=>n.id)], width:frame.width,height:frame.height,
    parts:parts.map(n=>[n.name,n.id]),text:labels.map(n=>n.characters),fonts:[...fonts.values()],
    components:[...masters.keys()]};
} catch (err) {
  frame.remove();
  throw err;
}
