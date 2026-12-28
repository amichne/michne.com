// Render the figures in full at build time. Each choice selects one view.
const times = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join("");
const svg = (w, h, body) =>
    `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false">${body}</svg>`;
const key = (tone, txt) => `<span class="k-key ${tone}"><i></i>${txt}</span>`;
const pair = (a, b) => `<div class="k-pair"><span>${a}</span><span>${b}</span></div>`;
const result = (content, caption) =>
    `<div class="k-body">${content}</div><div class="k-note">${caption}</div>`;
function figure(id, title, groups, render, selected = "0".repeat(groups.length)) {
    const controls = groups
        .map(
            ([name, ...opts], g) => `<div class="k-control" role="group" aria-label="${name}" hidden>
 <span>${name}</span><div>${opts.map((opt, i) => `<button type="button" aria-pressed="${i === +selected[g]}" data-option="${i}">${opt}</button>`).join("")}</div></div>`,
        )
        .join("\n");
    function panels(choice = "") {
        if (choice.length < groups.length)
            return times(groups[choice.length].length - 1, (i) => panels(choice + i));
        return `<div data-view="${choice}" ${selected === choice ? "" : "hidden"}>${render(...choice.split("").map(Number))}</div>\n`;
    }
    return `<figure class="kast-figure k-${id}">
 <figcaption>${title}</figcaption>
 ${controls}
 <div class="k-live" aria-live="polite" aria-atomic="true">${panels()}</div>
 </figure>`;
}

function servers() {
    return figure(
        "servers",
        "One flag, eight servers",
        [["Deployment", "As planned", "As deployed", "Rollback"]],
        (mode) => {
            const old = [0, 1, 8][mode];
            const rack = times(8, (i) => {
                const legacy = i >= 8 - old;
                const chassis = times(
                    3,
                    (j) => `<g transform="translate(3 ${4 + 17 * j})">
       <rect width="44" height="14" fill="var(--paper)" stroke="currentColor" stroke-width="1.5"/>
       <path d="M5 5h21m-21 4h21" stroke="currentColor" opacity=".52"/>
       <rect x="33" y="4" width="6" height="6" fill="currentColor"/></g>`,
                );
                return `<g transform="translate(${10 + i * 70} 30)" class="${legacy ? "k-red" : "k-blue"}">
       <path d="M25 -20v15m-5 -5 5 5 5 -5" fill="none" stroke="currentColor" stroke-width="1.5"/>
       <rect width="50" height="59" fill="currentColor" opacity=".17"/>
       <rect x=".75" y=".75" width="48.5" height="57.5" fill="none" stroke="currentColor" stroke-width="1.5" ${legacy ? 'stroke-dasharray="5 3"' : ""}/>
       ${chassis}
       <text x="25" y="82" text-anchor="middle" fill="currentColor" font-size="17">0${i + 1}</text>
     </g>`;
            });
            return result(
                svg(
                    560,
                    120,
                    `<path d="M35 10h490M280 0v10" fill="none" stroke="var(--rule-strong)" stroke-width="2"/>${rack}`,
                ) +
                    `<div class="k-legend">${key("k-blue", 8 - old + " new code")}${key("k-red", old + " Power Peg")}</div>`,
                [
                    "On every server, the flag would select the new feature.",
                    "The same flag that selected the new feature on seven servers still selected Power Peg on the eighth.",
                    "Removing the new code from the other seven servers let the flag reach Power Peg on all eight.",
                ][mode],
            );
        },
        "1",
    );
}

function files() {
    const pile = svg(
        98,
        60,
        times(
            4,
            (i) =>
                `<g transform="translate(${i * 13 + 6} ${13 - 4 * i})"><path d="M0 0h28l11 11v33H0Z M28 0v11h11" fill="var(--paper)" stroke="currentColor" stroke-width="1.4"/><path d="M7 16h24M7 22h19M7 28h23M7 34h13" stroke="currentColor"/></g>`,
        ),
    );
    return figure(
        "files",
        "Two copies of the same project",
        [["Search", "Skip file 4,001", "Read all files"]],
        (all) => {
            const copies = times(
                2,
                (i) => `<div>
     <div class="k-label">Program ${"AB"[i]}</div>
     <div class="k-pile k-blue">${pile}4,000 identical files</div>
     <div class="k-branch"></div>
     <div class="k-page ${all ? "" : "k-skip"}"><span>File 4,001 · ${all ? "read" : "skipped"}</span><b>${i ? "discount(cart)" : "// empty"}</b></div>
     <div class="k-branch"></div>
     <div class="k-answer ${all ? "k-green" : i ? "k-red" : ""}">${i && all ? "1 call found" : "0 calls found"}</div>
   </div>`,
            );
            return result(
                `<div class="k-copies">${copies}</div>`,
                all
                    ? "The first 4,000 files still agree. Reading one more file changes the answer for B."
                    : "The tool sees the same 4,000 files in both copies. It gets A right by luck and misses the only call in B.",
            );
        },
    );
}

function proof() {
    return figure(
        "proof",
        "Direct calls to Pricing.discount",
        [["rules() returns", "Unknown", "Pricing", "Refunds"]],
        (mode) => {
            const tone = ["k-gold", "k-green", "k-muted"][mode];
            return result(
                `<div class="k-label">Candidates</div>` +
                    pair("Refunds.kt:8", '<span class="k-muted">discarded</span>') +
                    pair(
                        "Checkout.kt:4",
                        `<span class="${tone}">${["open", "confirmed", "discarded"][mode]}</span>`,
                    ) +
                    `<div class="k-lists">${[1, 0].map((m, i) => `<div class="${mode === m ? tone : ""}"><div>${["Confirmed", "Open"][i]} · ${+(mode === m)}</div><b>${mode === m ? "Checkout.kt:4" : "∅"}</b></div>`).join("")}</div>`,
                [
                    "Which discount does Checkout.kt call? We need the return type of rules() to find out.",
                    "Checkout calls Pricing.discount. Refunds calls its own method.",
                    "Both lines call Refunds.discount. Neither calls Pricing.discount.",
                ][mode],
            );
        },
    );
}

// Aggregate groups, sorted by outcome. No pairing of cases across rows.
function grid(counts) {
    let start = 0;
    return svg(
        450,
        150,
        counts
            .map(([count, tone]) => {
                const path = times(count, () => {
                    const n = start++;
                    return "M" + ((n % 45) * 10 + 1) + " " + (Math.floor(n / 45) * 10 + 1) + "h8v8h-8Z";
                });
                return `<path class="${tone}" fill="currentColor" d="${path}"/>`;
            })
            .join(""),
    );
}
function accuracy() {
    return figure(
        "accuracy",
        "673 functions in http4k",
        [["Generated code", "Missing", "Present"]],
        (built) => {
            const exact = built ? 673 : 652;
            return result(
                `<div class="k-grids"><div>${pair("Text search", "227 exact")}${grid([
                    [227, "k-green"],
                    [435, "k-dim"],
                    [11, "k-red"],
                ])}
    ${key("k-dim", "435 lists with extras only")}${key("k-red", "11 lists missing calls")}</div>
    <div>${pair("Kast 1.0.2", exact + " exact")}${grid([
        [exact, "k-green"],
        [673 - exact, "k-gold"],
    ])}
    ${key("k-green", exact + " exact lists")}${key("k-gold", 673 - exact + " open questions")}</div></div>`,
                "Each square represents one function, grouped by outcome. " +
                    (built
                        ? "With generated code, all 673 Kast lists matched the compiler in the 14 modules checked."
                        : "Kast left 21 answers open. The missing definitions were in generated code."),
            );
        },
        "1",
    );
}
function transfer() {
    return figure(
        "transfer",
        "Who pays whom?",
        [
            ["Signature", "Before diff", "After diff"],
            ["Caller", "Settlement.kt", "TransferTest.kt"],
        ],
        (after, named) => {
            const reverse = after && !named;
            const tone = reverse ? "k-red" : "k-green";
            const account = (name, receiving) => {
                return `<div class="k-account"><span>${name} · ${receiving ? "to" : "from"}</span>
       <div class="k-coins ${tone}">${times(12, (i) => `<i class="${i < 8 ? "" : i < 10 ? (receiving ? "" : "k-lost") : receiving ? "k-gain" : "k-blank"}"></i>`)}</div>
       <span class="k-balance">$${receiving ? 120 : 80}</span></div>`;
            };
            return result(
                `<div class="k-call"><div><span class="k-muted">fun </span>transfer(<span class="k-blue">${after ? "to, from" : "from, to"}</span>, dollars)</div>
     <div>transfer(${named ? "from = mine, to = yours, dollars = 20" : "mine, yours, 20"})</div></div>
     <div class="k-flow">${account("mine", reverse)}
     <div class="k-amount ${tone}">$20${svg(100, 24, `<path d="M3 12h93m-10 -10 10 10 -10 10" transform="${reverse ? "translate(100 0) scale(-1 1)" : "translate(0 0)"}" fill="none" stroke="currentColor" stroke-width="2.5"/>`)}</div>
     ${account("yours", !reverse)}</div>
     <div class="k-total">Start with $100 each · $10 per block</div>`,
                reverse
                    ? "You pay me. The first argument is mine, and the first parameter is now to. I owe you $40."
                    : named
                      ? "I pay you. The test names both accounts, so they follow their parameters when the order changes."
                      : "I pay you. Before the diff, the first argument supplies from.",
            );
        },
        "10",
    );
}
function accounts() {
    return figure(
        "accounts",
        "Which zero can I trust?",
        [["loadAccounts()", "Missing", "AccountStore", "Map"]],
        (mode) => {
            return result(
                `<div class="k-expression">accounts<span class="k-blue">[id]</span> → <span class="${mode ? "k-green" : "k-gold"}">${["?", "AccountStore.get", "Map.get"][mode]}</span></div>
   <div class="k-report">${["Method", "Uses", "Status", "Exit", "AccountStore.clear", "0", "complete", "0", "AccountStore.get", mode === 1 ? "1" : "0", mode ? "complete" : "open", mode ? "0" : "10"].map((x, i) => `<span class="${i >= 10 && !mode ? "k-gold" : i === 6 || i === 10 ? "k-green" : ""}">${x}</span>`).join("")}</div>`,
                [
                    "The brackets rule out clear. Without a type for accounts, the compiler can’t tell us which get this line calls.",
                    "The build generated loadAccounts(). The same brackets now resolve to AccountStore.get.",
                    "Suppose loadAccounts() returned a Map instead. The brackets would call Map.get, leaving both lists complete and empty.",
                ][mode],
            );
        },
    );
}
function reviews() {
    return figure("reviews", "Forgotten calls Terra found", [], () => {
        return result(
            [
                ["Diff and source", 23],
                ["Add the list of unchanged uses", 33],
                ["Also ask it to check each use", 44],
            ]
                .map(
                    ([label, n]) =>
                        `<div class="k-row">${pair(label, `<b>${n} / 44</b>`)}<div class="k-ticks" aria-hidden="true">${times(44, (i) => `<i class="${i < n ? "k-green" : "k-fade"}"></i>`)}</div></div>`,
                )
                .join("") +
                `<div class="k-legend">${key("k-green", "Found")}${key("k-fade", "Missed")}</div>`,
            "Each tick counts one review. With the list alone, Terra missed 11 calls. With the same list and two more sentences, it missed none.",
        );
    });
}
function syntax() {
    return `<table class="kast-syntax"><thead><tr><th scope="col">You write</th><th scope="col">Kotlin calls</th></tr></thead><tbody>${[
        ["accounts<mark>[id]</mark>", "get"],
        ["accounts<mark>[id] =</mark> account", "set"],
        ["<mark>for</mark> (entry in ledger)", "iterator, hasNext, next"],
        ["val <mark>(id, total)</mark> = order", "component1, component2"],
        ["handler<mark>(request)</mark>", "invoke"],
    ]
        .map(([a, b]) => `<tr><td><code>${a}</code></td><td><code>${b}</code></td></tr>`)
        .join("")}</tbody></table>`;
}
function search() {
    const groups = [
        [2868, 46, 28415, 227, 673],
        [1456, 37, 21568, 1, 238],
        [1412, 9, 6847, 226, 435],
    ];
    const format = (n) => n.toLocaleString("en-US");
    return figure(
        "search",
        "Three ways to score a search",
        [["Functions", "All", "Shared names", "Other names"]],
        (mode) => {
            const [calls, miss, extras, exact, total] = groups[mode],
                found = calls - miss;
            const bar = (label, n, d) => {
                const percent = ((100 * n) / d).toFixed(1);
                return `<div class="k-row">${pair(label, "<b>" + percent + "%</b>")}<div class="k-bar"><i style="width:${percent}%"></i></div>
       <div class="k-sub">${format(n)} of ${format(d)}</div></div>`;
            };
            return result(
                bar("Call lines the search found", found, calls) +
                    bar("Search hits that were calls", found, found + extras) +
                    bar("Functions with exact lists", exact, total),
                [
                    "One extra line or one missed call is enough to spoil a function’s list.",
                    "At least three declarations share each name in this group. Only one search returned exactly the right lines.",
                    "Fewer than three declarations share each name here. Just over half the lists were exact.",
                ][mode],
            );
        },
    );
}
module.exports = { search, servers, files, proof, accuracy, transfer, accounts, reviews, syntax };
