---
title: "Famous Last Words: Nobody Calls This Function"
description: "You found four callers and updated all four. How do you know there isn't a fifth?"
date: 2026-12-26
layout: post.njk
tags: ["correctness", "proofs", "AI", "Kast"]
permalink: /posts/nobody-calls-this/
kastFigures: true
---

Knight Capital stopped using Power Peg in 2003. Two years later, Knight broke it without noticing.

Power Peg was part of Knight's order router. It divided a large order into smaller orders and kept a running
count of the shares that had traded. The count told it when to stop.

In 2005, Knight moved the code that maintained that count. No one verified that Power Peg would still stop.

In July 2012, Knight reused the flag that had activated Power Peg for a new feature. The router ran on eight
servers. Knight deployed the new code to seven of them.

On August 1, orders with that flag reached the eighth server. On that server, the flag still activated Power
Peg. While Knight tried to stop the damage, it removed the new code from the other seven servers, and the flag
activated Power Peg on those servers as well.

Power Peg processed 212 customer orders. Without its count, it did not stop when they were filled. In about 45
minutes, the router sent millions of orders to market. Knight lost more than $460 million.

{% kastFigure "servers" %}

The [SEC's order](https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf) describes the code that Knight
had stopped using nine years earlier. It was still "present and callable."

You probably have a less expensive version of this somewhere in your codebase.

```js
// unused?
```

The question mark is the honest part. One call would settle it. What would it take to prove there isn't one?

<div id="i-searched-for-it"></div>

## A search for the name can miss the call

Let's play a game. You pick a way to find callers. I get to see how you look before I decide where to put the
call.

If you tell me nobody calls the function and I can show you a call, I win.

Start with text search. Give the function a name distinctive enough to match only once.

```js
// pricing.js
// unused?
export default function calculateLegacyDiscount(cart) {
  return cart.total * 0.1;
}
```

```console
$ rg calculateLegacyDiscount
pricing.js
3:export default function calculateLegacyDiscount(cart) {
```

The search returns one match, the declaration. I put the call in `checkout.js`.

```js
// checkout.js
import applyPromo from "./pricing.js";

const cart = { total: 100 };
let total = cart.total;
total -= applyPromo(cart);
```

JavaScript lets an importing module choose its own name for a default export. This module chose `applyPromo`,
so the declaration's name never appears at the call.

<div id="i-updated-all-the-callers"></div>

## The $100 order that costs $10

Deleting the export would expose the call at once, because `checkout.js` would fail to load. The more
dangerous change is one that leaves the program running. Suppose the function changes to return the price
after the discount.

```js
export default function calculateLegacyDiscount(cart) {
  return cart.total * 0.9;
}
```

If the function has no callers, no call site needs an update. `checkout.js` still passes a cart and receives a
number. A type checker raises no objection unless the discount and the price [have distinct
types](https://www.michne.com/posts/semantic-ratchet/).

Checkout previously subtracted a $10 discount from $100. It now subtracts the $90 price, and the $100 order
costs $10.

Suppose I write "updated all four callers" in a pull request. You can see four changes in the diff and verify
each one. Where in the diff would you look for evidence that there isn't a fifth?

<div id="its-right-98-of-the-time"></div>

## What does 98.4% buy you?

I picked the name `applyPromo` to make a search fail. How often does that happen without my help?

I looked at 673 functions declared in the core module of [http4k](https://github.com/http4k/http4k). I sampled
them in four groups: functions with no calls, with one to five, with six or more, and functions whose name at
least three declarations share.

For each function, I added `@Deprecated`, ran the build, and recorded the lines where the compiler warned
about calls to it. I counted each file and line once per function, and I excluded imports and callable
references such as `::refund`. I then [compared those lines with a whole-word search for the function's
name](https://github.com/amichne/kast/blob/b26b268fa159cfe8abebf4be05195aa28242d1b6/experiments/answer-truth/compiler-oracle.md#text-search-finds-a-different-set-on-two-cases-of-three).
I left imports and the declaration line out of the search results.

Across 14 modules, the search found 2,822 of the 2,868 lines that the compiler flagged, or 98.4%.

But when I change one function, I want to know whether I have its whole list of callers and nothing else. The
search got that right for **227 of the 673 functions**, about one third.

The groups differ sharply. The search was exact for 1 of the 238 functions whose name three or more
declarations share, and for 226 of the other 435.

Most of the errors were extra matches. The search returned 28,415 lines that were not calls to the function in
question, 91% of everything it returned. They include comments, strings and calls to unrelated functions with
the same name.

{% kastFigure "search" %}

Extra matches can be removed by inspection. Missing matches cannot. A reader who examined all 28,415 extra
lines and correctly rejected every one would still lack 46 lines across 11 functions. This is one of them.

```kotlin
store[target]
```

The search was for `get`. In Kotlin, square brackets are another way to write a call to a function named
`get`, and the name does not appear on the line.

Inspection can reject every line a search returns. It cannot recover a line that the search never returned.

<div id="that-code-never-runs"></div>

## Will this call ever run?

The question so far has concerned calls in the source. A stronger question asks whether a call will ever
*run*.

Take a deterministic program with a fixed input. Give it no clock, no network and no randomness. Allow the
analysis unlimited time. Require only that it terminate and give the correct answer, yes or no, for every
program and input.

Consider the following program, in pseudocode.

```text
simulate(program, input)
launch()
```

`simulate` runs the given program on the given input, one instruction at a time, in isolation, with as much
memory as it requires. It returns exactly when that program halts. If the program runs forever, so does
`simulate`.

Does execution reach line two?

An answer of yes asserts that the given program halts on that input. An answer of no asserts that it runs
forever. Line one may hold any program and any input. An analysis that always answered correctly would
therefore solve the [halting problem](https://plato.stanford.edu/entries/computability/). Turing showed that
no algorithm can. Geoffrey Pullum [gives the proof in verse](https://pullum.ppls.ed.ac.uk/loopsnoop.html).

This result rules out only an analysis that always terminates and is always correct. An analysis that
sometimes answers "unknown" remains possible.

Now suppose I add a required argument to `launch`. Which line do you have to check?

Line two. Answering requires no knowledge of the program on line one.

That’s the question I ask in code review. Which calls in the source resolve to the declaration I changed? For
a direct call such as `applyPromo(cart)`, resolution follows the import back to `pricing.js`. In a statically
typed language, the compiler has already resolved every direct call in a program that compiles, and an
analysis can ask it for the result.

Resolution can still fail.

```js
handlers["on" + event.type](event);
```

Suppose a plugin fills in `handlers` at startup. The correct answer is that the target cannot be determined
without the registration code. That answer is useful, because it identifies where to look next.

<div id="i-checked-every-file"></div>

## The 4,001st file

Consider only direct calls. Suppose the project contains 4,001 files. The analysis examines 4,000 of them and
reports that nothing calls the function.

The analysis may know something about the remaining file from another source. It may hold a current index of
that file's calls, or the build may place the file in a module that cannot see the function. Either fact
justifies skipping the file. The case of interest is a file that *can* call the function and about which the
analysis has no information.

I'll play the adversary again. I make two copies of the project. In one, I put a call in the file you skipped.

{% kastFigure "files" %}

In one copy, the unexamined file is empty. In the other, it holds the only call in the project. Both copies
build. Everything the analysis observed is identical. Run with the same settings, including the same random
choices, the analysis must return the same answer for both.

"Nothing calls it" is wrong for one copy. "Something calls it" is wrong for the other. "That file was not
checked" is correct for both.

This is an *adversary argument*. The same technique shows that finding the largest number in an unsorted list
requires examining every number: whichever number the algorithm skips, the adversary makes it the largest.

If you publish a library, file 4,001 might be on my machine.

<div id="as-far-as-i-can-tell"></div>

## An empty second list makes the first list exact

A proof requires a fixed object. Fix one declaration, the source files in scope, and the build that gives
those files their meaning. Hold the source, generated code, dependencies, and compiler settings constant for
the duration of one search.

**Definition.** A *direct call* is a call in that source that the compiler resolves to the chosen declaration.
This includes `store[target]` when the chosen declaration is the corresponding `get`. A call through an
interface counts for the interface member to which it resolves. Which implementation runs is a separate
question.

The rest of the argument uses a Kotlin example small enough to read in full.

```kotlin
// Pricing.kt
class Pricing {
    // unused?
    fun discount(cart: Cart): Int = cart.total / 10

    // unused?
    fun coupon(cart: Cart): Int = 5
}
```

The target is `Pricing.discount(Cart)`. Two lines are candidates.

```kotlin
// Refunds.kt, line 8
cart.total - refunds.discount(cart)

// Checkout.kt, line 4
cart.total - rules().discount(cart)
```

The analysis keeps two lists. The first holds the calls it can confirm. The second holds the questions it
cannot answer.

In `Refunds.kt`, `refunds` has the type `Refunds`, which declares a `discount` of its own. The call resolves
to a different function. The analysis discards it, and it appears on neither list.

In `Checkout.kt`, the return type of `rules()` is unknown, because the build generates that function and the
build has not run. If `rules()` returns a `Pricing`, the line calls the target. If it returns a `Refunds`, the
line does not. The analysis cannot decide, so the candidate goes on the second list.

The analysis now holds no confirmed calls and one open question.

{% kastFigure "proof" %}

### Two obligations make the first list exact

An empty second list is not sufficient on its own. Any tool can return two empty lists without reading the
repository. Exactness requires the analysis to meet two obligations.

**Coverage.** Every expression in scope that could call the target becomes a candidate, in every syntax that
can express the call. That includes brackets, operators and `invoke`, where the name does not appear. The
analysis may skip a file only if it shows that the file cannot contain such an expression, or if a current
index yields the same candidates for it. A file that it cannot account for in either way goes on the second
list. The lack of a line number does not permit the analysis to leave the file out.

**Decision.** The analysis must give each candidate exactly one of three dispositions.

1. Confirm it and put it on the first list. This requires knowing that it resolves to the target.
2. Discard it. This requires knowing that it cannot resolve to the target.
3. Leave it open and put it on the second list. This is required whenever the analysis cannot decide, including when the obstacle lies in another file.

**Claim.** If the analysis meets both obligations and the second list is empty, the first list contains every
direct call in scope and nothing else.

*Proof.* Every call on the first list resolves to the target. The decision obligation requires it.

Suppose a direct call to the target is absent from the first list. The analysis must have accounted for the
file containing that call. Otherwise the file would be on the second list, which is empty. The coverage
obligation therefore made the call a candidate, and the decision obligation required one of three
dispositions. Discarding it would have been incorrect, because it resolves to the target. Leaving it open
would have put it on the second list, which is empty. The call is therefore on the first list, which
contradicts the assumption. ∎

**Corollary.** If both lists are empty, no source in scope calls the target directly.

The claim is conditional on the analysis meeting its obligations. An index that misses the brackets in
`store[target]` violates coverage. Mistaking `Refunds.discount` for `Pricing.discount` violates decision.
Printing the word *complete* repairs neither.

In the example, `Checkout.kt` remains on the second list. The analysis can point to line 4 and say exactly
what’s missing. What does `rules()` return?

People qualify a claim with "as far as I can tell." The second list states how far that is.

<div id="no-results-found"></div>

## Two ways to get zero

Ask the same question about `Pricing.coupon`. Every other line in the example has been ruled out. Whatever
type `rules()` returns, `rules().discount(cart)` cannot be a direct call to `coupon`. Both lists for `coupon`
are empty.

A tool that prints only the first list prints nothing for `coupon` and nothing for `discount`. The two outputs
are identical. Only the output for `coupon` supports the conclusion that the example contains no direct calls.
The answer for `discount` depends on line 4 of `Checkout.kt`. The tool knew that line and did not report it,
so the reader must find it again.

Even the complete answer for `coupon` does not, by itself, justify deleting the method. A use that is not a
direct call can still depend on it.

```kotlin
val applyCoupon = pricing::coupon
```

If the method were deleted, that line would not compile. Before deleting a function, one should also [check
callable references and calls through
interfaces](https://kast.michne.com/find-uses#before-you-delete-a-function). A framework can look up a method
by name at runtime, and a published method can be called from a project outside the analyzed build.

Return to the example without that reference, and suppose the goal is a list of every function with no direct
calls. The natural computation starts with all functions and subtracts those with confirmed calls.

Because `discount` has no *confirmed* call, the computation does not subtract it, and `discount` appears in
the result as a function with *no* calls. Subtract too few functions and the ones you missed look unused. For
this reason, [Kast refuses to subtract an incomplete set](https://kast.michne.com/queries#combine-results).

I built [Kast](https://kast.michne.com/) to report both lists. The following output comes from the example run
with [version 1.0.0](https://github.com/amichne/kast/releases/tag/v1.0.0), trimmed to the relevant lines.
`kast uses` reports source uses. In this example, every use of the two methods is a direct call.

```console
$ kast uses --name coupon --file src/main/kotlin/shop/Pricing.kt
Uses: complete, 0 uses.

$ kast uses --name discount --file src/main/kotlin/shop/Pricing.kt
Not complete: 0 rows are proven, and more can exist in:
- src/main/kotlin/shop/Checkout.kt@71-79: UNRESOLVED_TARGET.
```

Both counts are zero. Only the first supports the conclusion that this source contains no uses.

The reported range identifies `discount` on line 4 of `Checkout.kt`. Kast could not resolve `rules()`, so it
could not determine which `discount` that line calls.

Running the build generates `rules()`. `Checkout.kt` is unchanged, but the program under analysis has changed,
because the generated code is part of the source that was held fixed. The question must be asked again with
the generated file in the project.

```console
$ kast uses --name discount --file src/main/kotlin/shop/Pricing.kt
Uses: complete, 1 use:
- src/main/kotlin/shop/Checkout.kt: 4
```

`rules()` returns a `Pricing`. The line calls the target, and the complete answer establishes that it is the
only such call.

<div id="it-works-on-my-machine"></div>

## How the 673 answers held up

I returned to http4k and asked [Kast
1.0.2](https://github.com/amichne/kast/blob/b26b268fa159cfe8abebf4be05195aa28242d1b6/experiments/answer-truth/compiler-oracle.md#results-on-kast-102-28-december-2026)
for the call sites of each of the 673 functions. I compared the results with the same compiler warnings across
the same 14 modules.

In a checkout without the code that http4k's build generates, Kast left 21 answers open. Each one identified a
call in http4k's `connect` or `ai` modules that Kast could not resolve.

The cause was the same as with `rules()`. The calls went to functions that the build generates, and the build
had not run. Once the generated code was present, [all 21 answers were
complete](https://github.com/amichne/kast/blob/b26b268fa159cfe8abebf4be05195aa28242d1b6/experiments/answer-truth/compiler-oracle.md#where-kast-declines).

The generated code played the part of the 4,001st file. In this case, the tool reported it.

In that checkout, Kast marked all 673 answers complete, and all 673 matched the compiler line for line inside
the 14 modules that the compiler built. Uses that Kast reported in other modules, including the `connect` and
`ai` calls behind the 21 open answers, were not graded.

{% kastFigure "accuracy" %}

Text search gave me no warning about any of the 446 lists it got wrong. I needed the compiler to tell me which
ones they were.

This comparison has a limit. Kast and the compiler warnings share Kotlin's front end. If the front end
resolves a call to the wrong function, the two can agree on the wrong answer.

In `core/core`, I also [checked the calls in the compiled
bytecode](https://github.com/amichne/kast/blob/b26b268fa159cfe8abebf4be05195aa28242d1b6/experiments/answer-truth/compiler-oracle.md#the-bytecode-oracle-agrees-with-the-compiler-everywhere).
The two sets of locations agreed for all 673 functions in that module. This check confirms where the calls
are. The same compiler still chose which function each call targets.

The bytecode check has a second limitation. In earlier runs, when the bytecode reader disagreed with Kast and
the source showed the reader was wrong, I corrected the reader. An error they share would stay hidden.

Zero wrong answers among 673 complete ones gives a one-sided 95% upper bound of 0.44% on the rate of wrong
complete answers, for functions sampled this way. Agreement on 673 answers nevertheless cannot prove that Kast
will answer the next question correctly.
[Dijkstra](https://www.cs.utexas.edu/~EWD/transcriptions/EWD02xx/EWD249/EWD249.html) stated this limit in
1970.

> Program testing can be used to show the presence of bugs, but never to show their absence!

<div id="the-agent-will-catch-it"></div>

## Will the agent catch it?

A reviewer who knows the codebase may ask why a change leaves checkout untouched. An agent has no such
history. The question is whether a list of unchanged uses can supply it.

I [asked GPT-6.1 Terra to review 44 changes to
http4k](https://github.com/amichne/kast/tree/b26b268fa159cfe8abebf4be05195aa28242d1b6/experiments/answer-truth#gate-d).
Each change left one call in another file unmodified. The new parameter had a default value that throws, so
omitting the argument remained legal Kotlin. A review succeeded only if it identified the unmodified call, or
named the function that makes it along with that function's class or file.

One change, in the [`urlEncoded`
example](https://github.com/amichne/kast/blob/b26b268fa159cfe8abebf4be05195aa28242d1b6/experiments/answer-truth/README.md#L247-L248),
also broke a second declaration, and that edit did not compile. It remains one of the 44 cases.

The reports in Terra's runs came from a development build of Kast that predates version 1.0. In an earlier run
on the same 44 changes, each review that missed the call said that existing calls could now throw, without
naming the call. I therefore wrote [one
instruction](https://github.com/amichne/kast/blob/b26b268fa159cfe8abebf4be05195aa28242d1b6/experiments/answer-truth/gate-d-preregistration-d5.md)
to follow the report.

> Check every use listed above against the change. Report each use that the change breaks as its own finding, at that use's file and line.

A later run, registered before it started, compared the conditions side by side. Given the diff and its own
search, Terra identified the broken call in 23 of the 44 cases. Given Kast's report as well, it identified 33.
In each of the 11 cases it missed, the broken call appeared in the report. Given the report and the
instruction, it identified all 44.

Because I wrote the instruction after seeing these 44 cases, they are not an independent test of it.

Haiku 5.5 reviewed the same changes in three runs, the last with Kast 1.0.2. It identified the broken call in
39 to 43 cases without the report, in 43 or 44 with the report, and in all 44 each time with the report and
the instruction.

<div id="nobody-calls-this"></div>

## Where did you stop looking?

Return to `pricing.js`. Keep the function. Delete the comment. `checkout.js` calls it on line 6.

An analysis that could not read `checkout.js` should report that fact. Reading one named file is inexpensive.
The comment `// unused?` names no file, so the search must begin again.

The same standard applies to a pull request that reports four updated callers. If it cannot rule out a fifth,
it should state where the search did not reach.

One further move remains available to the adversary.

Suppose the reviewer had received the exact source that Knight intended to deploy. An analysis could have
accounted for every file and proved, correctly, that the new router did not contain Power Peg.

The eighth server was running the old router.

## Further reading

- Securities and Exchange Commission, [In the Matter of Knight Capital Americas LLC](https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf), 2013.
- Geoffrey K. Pullum, [Scooping the Loop Snooper](https://pullum.ppls.ed.ac.uk/loopsnoop.html). The proof by contradiction, in verse.
- Edsger W. Dijkstra, [Notes on Structured Programming](https://www.cs.utexas.edu/~EWD/transcriptions/EWD02xx/EWD249/EWD249.html), 1970, on what testing can establish about the absence of bugs.
- Alexis King, [Parse, don't validate](https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/), on preserving what a program already knows.
