(() => {
    "use strict";
    const $ = (id) => document.getElementById(id),
        esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
    const cmp = (a, b) => ORDER.indexOf(a) - ORDER.indexOf(b);
    /* ---- example project ---- */
    const F = {
        postOrder: "api",
        nightlyJob: "api",
        postExchange: "api",
        supportSwap: "api",
        submitsOrder: "test",
        repricesOrder: "test",
        cancelsOrder: "test",
        submitOrder: "orders",
        retryPayment: "orders",
        exchangeItem: "orders",
        repriceOrder: "orders",
        cancelOrder: "orders",
        settleDispute: "orders",
        charge: "payments",
        refund: "payments",
    };
    const ORDER = Object.keys(F),
        INTERNAL = ["repriceOrder"];
    const BASE = [
        ["postOrder", "submitOrder"],
        ["nightlyJob", "retryPayment"],
        ["nightlyJob", "settleDispute"],
        ["postExchange", "exchangeItem"],
        ["supportSwap", "exchangeItem"],
        ["supportSwap", "cancelOrder"],
        ["submitsOrder", "submitOrder"],
        ["repricesOrder", "repriceOrder"],
        ["cancelsOrder", "cancelOrder"],
        ["submitOrder", "charge"],
        ["retryPayment", "charge"],
        ["exchangeItem", "charge"],
        ["repriceOrder", "charge"],
        ["exchangeItem", "refund"],
        ["repriceOrder", "refund"],
        ["cancelOrder", "refund"],
        ["settleDispute", "refund"],
    ];

    /* ---- blocks: each step is a pure function from a set to a set ---- */
    const START = {
        charge: {
            t: "Start at charge",
            f: "--name charge --in payments --kind function",
            s: () => ["charge"],
        },
        refund: {
            t: "Start at refund",
            f: "--name refund --in payments --kind function",
            s: () => ["refund"],
        },
        orders: {
            t: "Start at orders functions",
            f: "--all --kind function --in orders --source-set main",
            s: () => ORDER.filter((n) => F[n] == "orders"),
        },
        tests: {
            t: "Start at orders tests",
            f: "--all --kind function --in orders --source-set test",
            s: (env) =>
                ORDER.filter((n) => F[n] == "test").concat(env.addTest ? ["exchangesAnItem"] : []),
        },
    };
    const OPS = {
        callers: { t: "Follow callers", f: () => "--relation callers", k: "follow" },
        callees: { t: "Follow callees", f: () => "--relation callees", k: "follow" },
        public: { t: "Keep public functions", f: () => "--visibility public", k: "keep" },
        intersect: { t: "Intersect with", f: (w) => `--intersect "$${w}"`, k: "both", w: 1 },
        union: { t: "Union with", f: (w) => `--union "$${w}"`, k: "either", w: 1 },
        minus: { t: "Subtract", f: (w) => `--minus "$${w}"`, k: "less", w: 1 },
    };
    const SAVED0 = {
        refunders: { start: "refund", steps: [{ op: "callers" }] },
        tested: { start: "tests", steps: [{ op: "callees" }] },
    };

    function run(st, env) {
        // env: {saved, gap, edges}
        let out = [];
        const from = st.start.startsWith("$")
            ? run(env.saved[st.start.slice(1)], env).at(-1)
            : { set: START[st.start].s(env), part: false };
        out.push({ set: from.set, part: from.part, stop: from.stop, drop: [], edges: [] });
        for (const { op, w } of st.steps) {
            const a = out.at(-1);
            if (a.stop) {
                out.push({ ...a, later: 1 });
                continue;
            }
            let r = { set: [], part: a.part, drop: [], edges: [] };
            if (op == "callers" || op == "callees") {
                const [i, o] = op == "callers" ? [1, 0] : [0, 1];
                r.edges = env.edges.filter((e) => a.set.includes(e[i]));
                if (env.gap && op == "callees" && a.set.includes("repricesOrder")) {
                    r.edges = r.edges.filter((e) => e[0] != "repricesOrder");
                    r.part = true;
                }
                r.set = [...new Set(r.edges.map((e) => e[o]))];
            } else if (op == "public") {
                r.set = a.set.filter((n) => !INTERNAL.includes(n));
            } else {
                const b = run(env.saved[w], env).at(-1);
                if (b.stop) {
                    r = { ...r, stop: b.stop, set: [] };
                } else if (op == "minus" && b.part) {
                    const full = run(env.saved[w], { ...env, gap: false }).at(-1).set;
                    r.stop = { w, wrong: a.set.filter((n) => full.includes(n) && !b.set.includes(n)) };
                    r.set = [];
                } else {
                    r.part = a.part || b.part;
                    r.set =
                        op == "intersect"
                            ? a.set.filter((n) => b.set.includes(n))
                            : op == "union"
                              ? [...new Set([...a.set, ...b.set])]
                              : a.set.filter((n) => !b.set.includes(n));
                }
            }
            r.set = [...r.set].sort(cmp);
            if (!r.stop && !["callers", "callees", "union"].includes(op))
                r.drop = a.set.filter((n) => !r.set.includes(n));
            out.push(r);
        }
        return out;
    }
    const c = (x, y, r = 9, f = "var(--paper)", s = "") =>
        `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="var(--ink)" stroke-width="2.5" ${s}/>`;
    const G = "var(--reading-green)";
    const ar = (x1, y1, x2, y2, col = "var(--ink)", w = 2.5) => {
        const a = Math.atan2(y2 - y1, x2 - x1),
            h = 8,
            p = (d) =>
                `${(x2 - h * Math.cos(a + d)).toFixed(1)} ${(y2 - h * Math.sin(a + d)).toFixed(1)}`;
        return `<path d="M${x1} ${y1}L${x2} ${y2}M${p(0.6)}L${x2} ${y2}L${p(-0.6)}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
    };
    const venn = (k) => {
        const M = "M50 6.1A24 24 0 0 1 50 41.9A24 24 0 0 1 50 6.1Z",
            a = '<circle cx="34" cy="24" r="24"',
            b = '<circle cx="66" cy="24" r="24"',
            st = 'stroke="var(--ink)" stroke-width="2.5"';
        return (
            `${a} fill="${k == "either" || k == "less" ? G : "var(--paper)"}"/>${b} fill="${k == "either" ? G : "var(--paper)"}"/>` +
            (k == "both" ? `<path d="${M}" fill="${G}"/>` : "") +
            `${a} fill="none" ${st}/>${b} fill="none" ${st}/>`
        );
    };
    const ICON = {
        start: c(50, 24, 13, G),
        follow:
            ar(24, 10, 60, 21) + ar(24, 38, 60, 27) + c(14, 10, 8, G) + c(14, 38, 8, G) + c(72, 24, 9),
        callees:
            ar(26, 21, 64, 10) + ar(26, 27, 64, 38) + c(14, 24, 9) + c(76, 10, 8, G) + c(76, 38, 8, G),
        keep: c(18, 24, 9, G) + c(50, 24, 9, "none", 'stroke-dasharray="4 4"') + c(82, 24, 9, G),
    };
    const icon = (k, w = 76) =>
        `<svg width="${w}" height="${w / 2}" viewBox="-2 -2 104 52" aria-hidden="true">${ICON[k] || venn(k)}</svg>`;
    const iconOf = (s) => icon(s.op == "callees" ? "callees" : OPS[s.op].k);
    /* ---- state ---- */
    const copyOf = (o) => JSON.parse(JSON.stringify(o));
    const ASKS = [
        {
            q: "Both, no direct test",
            start: "charge",
            steps: [
                { op: "callers" },
                { op: "intersect", w: "refunders" },
                { op: "minus", w: "tested" },
            ],
        },
        {
            q: "Who calls it?",
            start: "charge",
            steps: [
                { op: "callers" },
                { op: "intersect", w: "refunders" },
                { op: "minus", w: "tested" },
                { op: "callers" },
            ],
        },
        {
            q: "Public, no direct test",
            start: "orders",
            steps: [{ op: "public" }, { op: "minus", w: "tested" }],
        },
    ];
    let S = {
        start: ASKS[0].start,
        steps: copyOf(ASKS[0].steps),
        sel: 3,
        saved: copyOf(SAVED0),
        gap: false,
    };
    const env = () => ({ saved: S.saved, gap: S.gap, edges: BASE });
    const same = (a, b) => JSON.stringify([a.start, a.steps]) == JSON.stringify([b.start, b.steps]);
    const list = (a) => (a.length ? a.join(", ") : "none");

    /* ---- commands ---- */
    const flags = (st) => [
        st.start.startsWith("$") ? `--from "${st.start}"` : START[st.start].f,
        ...st.steps.map((s) => OPS[s.op].f(s.w)),
    ];
    const needs = (st, acc = []) => {
        for (const w of [st.start.startsWith("$") && st.start.slice(1), ...st.steps.map((s) => s.w)])
            if (w && !acc.includes(w)) {
                needs(S.saved[w], acc);
                acc.push(w);
            }
        return acc;
    };
    /* ---- one block changed ---- */
    const C = { op: "callers" },
        T = { op: "minus", w: "tested" };
    const VARS = [
        {
            q: "Charges and refunds, with no direct test",
            k: "both",
            hl: -1,
            start: "charge",
            steps: [C, { op: "intersect", w: "refunders" }, T],
        },
        {
            q: "Charges but doesn't refund, with no direct test",
            k: "less",
            hl: 1,
            start: "charge",
            steps: [C, { op: "minus", w: "refunders" }, T],
        },
        {
            q: "Charges or refunds, with no direct test",
            k: "either",
            hl: 1,
            start: "charge",
            steps: [C, { op: "union", w: "refunders" }, T],
        },
        {
            q: "Charges and refunds, and has a direct test",
            k: "both",
            hl: 2,
            start: "charge",
            steps: [C, { op: "intersect", w: "refunders" }, { op: "intersect", w: "tested" }],
        },
    ];

    // Write the dependencies before the query that uses them.
    function script(st) {
        const names = needs(st);
        const line = (flags) => flags.join(" \\\n  ");
        const setup = names.length
            ? `set -euo pipefail
save() {
  kast recipe collect "$@" --json |
    jq -er 'select(.completeness.state == "COMPLETE") | .result // empty'
}

${names.map((name) => `${name}=$(save ${line(flags(S.saved[name]))})`).join("\n")}

`
            : "";
        return setup + "kast recipe collect " + line(flags(st));
    }

    // Keep the names readable on phones by splitting them at a camel-case boundary.
    function graph(stage) {
        const svg = $("g"),
            compact = svg.clientWidth < 490;
        const W = compact ? 338 : 602,
            H = compact ? 383 : 331;
        const columns = compact ? [51, 182, 300] : [82, 321, 539];
        const pos = {};
        const place = (group, column, y, dy, width) => {
            ORDER.filter((n) => F[n] === group).forEach(
                (n, i) => (pos[n] = { x: columns[column], y: y + dy * i, w: width }),
            );
        };
        place("api", 0, 41, compact ? 45 : 38, compact ? 96 : 152);
        place("test", 0, compact ? 257 : 221, compact ? 48 : 41, compact ? 96 : 152);
        place("orders", 1, compact ? 61 : 54, compact ? 55 : 46, compact ? 96 : 156);
        place("payments", 2, compact ? 122 : 110, compact ? 146 : 117, compact ? 70 : 112);
        svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
        svg.setAttribute("aria-label", "Arrows point from callers to callees. " + $("cap").textContent);
        const label = (i, y, name) => `<text class="kb-group" x="${columns[i]}" y="${y}">${name}</text>`;
        let h =
            label(0, 14, "api") +
            label(0, compact ? 230 : 195, "tests") +
            label(1, 14, "orders") +
            label(2, 14, "payments");
        const active = (e) => stage.edges.includes(e);
        for (const e of BASE.slice().sort((a, b) => Number(active(a)) - Number(active(b)))) {
            const [a, b] = e.map((n) => pos[n]);
            const x = a.x + a.w / 2,
                y = b.x - b.w / 2,
                mid = (x + y) / 2;
            const gap = S.gap && e[0] === "repricesOrder";
            h += `<g class="kb-link ${active(e) ? "is-active" : gap ? "is-gap" : ""}"><path d="M${x} ${a.y} C${mid} ${a.y} ${mid} ${b.y} ${y - 3} ${b.y}" stroke="currentColor" fill="none"/><path d="M${y} ${b.y}l-6 -3v6Z" fill="currentColor"/></g>`;
        }
        for (const [n, { x, y, w }] of Object.entries(pos)) {
            const rows = compact ? n.split(/(?=[A-Z])/) : [n],
                height = compact ? 36 : 27;
            const selected = stage.set.includes(n),
                dropped = stage.drop.includes(n);
            h += `<g class="kb-node ${selected ? "is-selected" : dropped ? "is-removed" : ""}"><rect x="${x - w / 2}" y="${y - height / 2}" width="${w}" height="${height}"/>${rows.map((word, i) => `<text x="${x}" y="${y + 4 + (i - (rows.length - 1) / 2) * 14}">${word}</text>`).join("")}</g>`;
        }
        svg.innerHTML = h;
    }

    function editor(step, index, names) {
        const option = (key, label, value) =>
            `<option value="${key}" ${key === value ? "selected" : ""}>${label}</option>`;
        if (!step)
            return `<div class="kb-edit"><select id="start" aria-label="Starting set">
    ${Object.entries(START)
        .map(([k, o]) => option(k, o.t, S.start))
        .join("")}
    ${names.map((n) => option("$" + n, "Start from saved " + n, S.start)).join("")}</select></div>`;
        return `<div class="kb-edit">
    <select id="op" aria-label="Operation">${Object.entries(OPS)
        .map(([k, o]) => option(k, o.t, step.op))
        .join("")}</select>
    ${step.w ? `<select id="with" aria-label="Saved set">${names.map((n) => option(n, n, step.w)).join("")}</select>` : ""}
    <div><button data-mv="-1" ${index < 2 ? "disabled" : ""}>Up</button>
    <button data-mv="1" ${index === S.steps.length ? "disabled" : ""}>Down</button>
    <button data-rm>Remove</button></div></div>`;
    }

    const count = (r) => (r.stop ? "–" : r.set.length + (r.part ? "+" : ""));
    function render() {
        const results = run(S, env()),
            names = Object.keys(S.saved);
        const selected = results[S.sel],
            final = results.at(-1);
        $("asks").innerHTML = ASKS.map(
            (a, i) => `<button data-ask="${i}" aria-pressed="${same(a, S)}">${a.q}</button>`,
        ).join("");
        $("stack").innerHTML = results
            .map((r, i) => {
                const s = S.steps[i - 1],
                    on = i === S.sel;
                const title = s
                    ? OPS[s.op].t + (s.w ? " " + s.w : "")
                    : S.start.startsWith("$")
                      ? "Start from " + S.start.slice(1)
                      : START[S.start].t;
                return `<li ${on ? 'class="current"' : ""}>
      <button class="kb-step" data-sel="${i}" aria-expanded="${on}">${s ? iconOf(s) : icon("start")}
      <span>${title}</span><span class="kb-flag">${esc(flags(S)[i])}</span><b>${count(r)}</b></button>
      ${on ? editor(s, i, names) : ""}
      ${on && i < S.steps.length && !r.stop ? `<div class="kb-preview">${r.part ? "Known so far" : "This step"} · ${list(r.set)}</div>` : ""}</li>`;
            })
            .join("");
        const limit = S.steps.length >= 8;
        $("add").innerHTML =
            Object.entries({ callers: "Follow", intersect: "Combine", public: "Filter" })
                .map(
                    ([key, t]) => `<button data-add="${key}" ${limit ? "disabled" : ""}>+ ${t}</button>`,
                )
                .join("") + (limit ? "Eight steps in this demo. Save to continue." : "");
        const label = selected.stop
            ? selected.later
                ? "An earlier step stopped the query."
                : "This subtraction needs a complete set."
            : (selected.part ? "Known at step " : "Step ") + (S.sel + 1) + " · " + list(selected.set);
        $("cap").textContent = label;
        graph(selected);
        const answer = $("ans");
        answer.className = final.stop ? "blocked" : final.part ? "partial" : "";
        if (final.stop) {
            const { w, wrong } = final.stop;
            answer.innerHTML = `<b>Subtraction blocked</b><span>${w} is incomplete.${wrong.length ? " Subtracting the known rows would incorrectly keep " + list(wrong) + "." : ""}</span>`;
        } else {
            answer.innerHTML = `<b>${final.part ? "Partial answer" : "Final answer"}</b><span>${list(final.set)}${final.part ? " (more may exist)" : ""}</span>`;
        }
        $("shelf").innerHTML =
            "<span>Saved sets</span>" +
            names
                .map((n) => {
                    const r = run(S.saved[n], env()).at(-1);
                    return `<button data-open="${n}" title="Open the steps for ${n}">${n} · ${r.stop ? "blocked" : count(r)}</button>`;
                })
                .join("") +
            `<button id="save" ${final.stop || names.length >= 6 ? "disabled" : ""}>${names.length >= 6 ? "Shelf full" : "Save answer"}</button><button id="reset">Reset</button>`;
        $("gap").checked = S.gap;
        $("code").textContent = script(S);
    }

    function choose(query) {
        S.start = query.start;
        S.steps = copyOf(query.steps);
        S.sel = S.steps.length;
    }
    $("builder").addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b || b.classList.contains("copy-code")) return;
        const d = b.dataset;
        if (d.ask != null) choose(ASKS[d.ask]);
        else if (d.sel != null) S.sel = Number(d.sel);
        else if (d.add) {
            const s = { op: d.add };
            if (OPS[d.add].w) s.w = Object.keys(S.saved).at(-1);
            S.steps.push(s);
            S.sel = S.steps.length;
        } else if (d.rm != null) {
            S.steps.splice(S.sel - 1, 1);
            S.sel--;
        } else if (d.mv) {
            const i = S.sel - 1,
                j = i + Number(d.mv);
            [S.steps[i], S.steps[j]] = [S.steps[j], S.steps[i]];
            S.sel = j + 1;
        } else if (d.open) choose(S.saved[d.open]);
        else if (b.id === "save") {
            const name = "set" + (Object.keys(S.saved).length - 1);
            S.saved[name] = { start: S.start, steps: copyOf(S.steps) };
            choose({ start: "$" + name, steps: [] });
        } else if (b.id === "reset") {
            S.saved = copyOf(SAVED0);
            S.gap = false;
            choose(ASKS[0]);
        } else return;
        render();
        const key = Object.keys(d)[0];
        const target = key && $("builder").querySelector(`[data-${key}="${d[key]}"]:not(:disabled)`);
        const focus = target || $("stack").querySelector('[aria-expanded="true"]');
        focus.focus({ preventScroll: true });
        if (focus.getBoundingClientRect().top < 0 || focus.getBoundingClientRect().bottom > innerHeight)
            focus.scrollIntoView({ block: "nearest" });
    });
    $("builder").addEventListener("change", (e) => {
        const { id, value, checked } = e.target,
            s = S.steps[S.sel - 1];
        if (id === "op") {
            s.op = value;
            if (OPS[value].w) s.w = s.w || Object.keys(S.saved)[0];
            else delete s.w;
        } else if (id === "with") s.w = value;
        else if (id === "start") S.start = value;
        else if (id === "gap") S.gap = checked;
        else return;
        render();
        $(id)?.focus({ preventScroll: true });
    });

    $("vars").innerHTML = VARS.map((v, i) => {
        const answer = run(v, { saved: SAVED0, gap: false, edges: BASE }).at(-1).set;
        return `<button data-var="${i}">${icon(v.k)}<span><b>${v.q}</b>
  ${v.steps.map((s, j) => `<span class="kb-line ${j === v.hl ? "changed" : ""}">${esc(OPS[s.op].f(s.w))}</span>`).join("")}
  <span class="kb-result">${list(answer)}</span></span><span aria-hidden="true">↗</span></button>`;
    }).join("");
    $("vars").addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        choose(VARS[b.dataset.var]);
        S.gap = false;
        render();
        $("stack").querySelector('[aria-expanded="true"]').focus({ preventScroll: true });
        $("builder").scrollIntoView({ block: "start" });
    });

    function rerun() {
        const added = $("new-test").checked;
        const edges = added ? [...BASE, ["exchangesAnItem", "exchangeItem"]] : BASE;
        const stages = run(VARS[0], { saved: SAVED0, gap: false, edges, addTest: added });
        $("counts").innerHTML =
            `<div class="kb-totals">${["Start", "Callers", "Both", "No test"].map((label, i) => `<div>${label}<strong>${count(stages[i])}</strong></div>`).join("")}</div><div class="k-note">${added ? "Pass. The answer is complete and empty." : "Fail. No test calls exchangeItem directly."}</div>`;
    }
    $("new-test").addEventListener("change", rerun);
    for (const id of ["builder", "variations", "rerun"]) $(id).hidden = false;
    render();
    rerun();
    new ResizeObserver(() => graph(run(S, env())[S.sel])).observe($("g").parentElement);
})();
