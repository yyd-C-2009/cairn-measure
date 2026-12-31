// Single display equation in a comment. Build only MathML nodes, never HTML.
export function displayMath(source) {
  const match = /^#\s*\$\$(.+?)\$\$$/.exec(source.trim());
  if (!match || match[1].length > 2048) return null;
  const tokens = match[1].match(/\\[a-zA-Z]+|\d+(?:\.\d+)?|\S/g) || [];
  let i = 0;
  function node(tag, ...children) {
    const n = document.createElementNS("http://www.w3.org/1998/Math/MathML", tag);
    n.append(...children);
    return n;
  }
  function atom(depth) {
    if (depth > 32 || i >= tokens.length) throw new SyntaxError();
    const t = tokens[i++];
    if (t === "{") {
      const row = sequence(depth + 1);
      if (tokens[i++] !== "}") throw new SyntaxError();
      return row;
    }
    if (t === "\\frac") return node("mfrac", atom(depth + 1), atom(depth + 1));
    if (t === "\\sqrt") return node("msqrt", atom(depth + 1));
    if (t === "\\pi") return node("mi", "π");
    if (/^[a-zA-Z]$/.test(t)) return node("mi", t);
    if (/^\d/.test(t)) return node("mn", t);
    if ("+-=()/·".includes(t)) return node("mo", t === "-" ? "−" : t);
    throw new SyntaxError();
  }
  function sequence(depth) {
    const row = node("mrow");
    while (i < tokens.length && tokens[i] !== "}") {
      let base = atom(depth);
      if (tokens[i] === "^" || tokens[i] === "_") {
        const tag = tokens[i++] === "^" ? "msup" : "msub";
        base = node(tag, base, atom(depth));
      }
      row.append(base);
    }
    return row;
  }
  try {
    const math = node("math", sequence(0));
    if (i !== tokens.length) return null;
    math.setAttribute("display", "block");
    return math;
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}
