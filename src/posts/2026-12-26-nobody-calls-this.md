---
title: "Famous Last Words: Nobody Calls This Function"
description: "You found four callers and updated all four. How do you know there isn't a fifth?"
date: 2026-12-26
layout: post.njk
tags: ["correctness", "proofs", "AI", "Kast"]
permalink: /posts/nobody-calls-this/
---

Knight Capital stopped using Power Peg in 2003. Two years later, they broke it.

Power Peg was part of Knight's order router. It split a large order into smaller ones and kept a running
count of how many shares had traded. That's how it knew when to stop.

In 2005, Knight moved the code that kept count. Nobody checked whether Power Peg would still stop.

In July 2012, Knight reused Power Peg's flag for a new feature.
The router ran on eight servers. The new code made it onto seven of them.

On August 1, the eighth server received 212 orders with that flag set. On that server, the flag still
meant Power Peg.

The router kept sending orders to market long after it had filled the customers' orders. In about
45 minutes, it sent millions of orders. Knight lost over $460 million.

The [SEC's order](https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf) describes the code Knight
had stopped using nine years earlier. It was still "present and callable."

You probably have a much less expensive version of this somewhere in your codebase.

```js
// unused?
```

The question mark is the honest part. One call would settle it. What would it take to prove there isn't one?

## I searched for it

Let's play a game. You pick the tool you'd normally use to find callers. I get to see how you're going to
look before I decide where to put the call.

If you tell me nobody calls my function and I can show you a call, I win.

Let's start with `rg`. I'll even give the function a name long enough that you only get one hit.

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

One match. It's the declaration.

I put the call in `checkout.js`.

```js
// checkout.js
import applyPromo from "./pricing.js";

const cart = { total: 100 };
let total = cart.total;
total -= applyPromo(cart);
```

JavaScript lets me pick a name when I import a default export. I picked one.

## I updated all the callers

Delete the export and `checkout.js` won't load. You find out almost immediately where I hid the call.

The change that worries me is the one that lets checkout keep running. Say we want the function to
return the price *after* the discount.

```js
export default function calculateLegacyDiscount(cart) {
  return cart.total * 0.9;
}
```

Of course, we'd have to update all the callers. Fortunately, we don't have any.

Checkout still passes in a cart and gets a number back. A type checker won't object unless we
[give the discount and the price distinct types](/posts/semantic-ratchet/).

Checkout used to subtract a $10 discount from $100. Now it subtracts the $90 price.

Our $100 order costs $10.

Now suppose I write "updated all four callers" in a pull request. You can see all four changes in the diff.

How do you review the part where I told you there wasn't a fifth?

## It's right 98% of the time

I wrote both halves of that example. How often would a search miss a call in a project I didn't write?

I tried it on 673 functions in [http4k](https://github.com/http4k/http4k). For each function, I added
`@Deprecated`, ran the build, and recorded the lines where the compiler warned about calls to it.
Then I [compared those lines with a whole-word search for the function's name](https://github.com/amichne/kast/blob/1fb6a1a8f37fcf65d066b7b1ddb231cba61ba225/experiments/answer-truth/compiler-oracle.md#text-search-finds-a-different-set-on-two-cases-of-three).

Across 14 modules, the search found 2,822 of the 2,868 lines the compiler flagged. That's a little over 98%.

But I'm usually changing one function at a time. How often did I get exactly the right list for *that function*?

**227 times out of 673.** About a third.

Most of the trouble was extra matches. The search gave me 28,415 lines I didn't need, including comments
and calls to unrelated functions with the same name.

Suppose I read all 28,415 and correctly crossed out every one. I'd still be missing 46 lines across
11 functions. Here's one of them.

```kotlin
store[target]
```

I was searching for `get`. In Kotlin, square brackets are another way to write a call to a function
named `get`. The name isn't on the line.

You can check every line you were given and never learn about the line you weren't.

## That code never runs

So far you've been looking for calls in the source. Let's make the game harder for a minute.
Can you tell me whether a call will ever *run*?

I'll give you as much time as you need. Your tool takes a program and the name of a function.
It has to answer for every program, and it has to be right every time.

I have one other requirement. I'd like to be able to import it.

```js
// contrary.js
import { neverCalled } from "your-perfect-tool";

function launch() {
  console.log("launched");
}

if (neverCalled("contrary.js", "launch")) {
  launch();
}
```

What should `neverCalled` return?

If it returns `true`, it just told me nobody calls `launch`. So I call it.

If it returns `false`, it says `launch` gets called. I skip the call and the program exits.

Both answers are wrong. So the tool I asked for can't exist. That's a proof by contradiction,
and it takes one `if`.

It's the trick behind the proof that the [halting problem](https://plato.stanford.edu/entries/computability/)
is undecidable, which goes back to Alan Turing in 1936. Geoffrey Pullum [does it in verse](https://pullum.ppls.ed.ac.uk/loopsnoop.html).

So no tool can tell you, for every program, that a function never runs. You never needed that answer.

Say I'm changing the signature of `launch`. Which line should I check?

You can point straight to `launch();` inside the `if`. You managed that without solving the halting problem.

That's the question I want answered in a code review. Which calls in the source resolve to the
declaration I'm changing? For a direct call like `applyPromo(cart)`, we can follow the import all the
way back to `pricing.js`.

Sometimes the trail goes cold.

```js
handlers["on" + event.type](event);
```

Suppose a plugin fills in `handlers` at startup. "I can't tell without the registration code" is a good
answer. Now I know where to look next.

## I checked every file

Let's stick to direct calls. Your tool reads 4,000 files and tells me nobody calls my function.

There are 4,001 files.

Maybe your parser couldn't read the last one. Maybe it's in a module you didn't import.
Either way, I can legally call my function from that file, and you know nothing about its contents.

I put the call there.

<figure class="ratchet-figure">
  <img src="/posts/nobody-calls-this/unopened-file.svg" width="480" height="470" alt="The tool reads the same files in two programs. The one file it skips is empty in the first program and contains a call in the second. It reports no calls in either program.">
  <figcaption>Two programs, one answer. The tool is right about the first by luck.</figcaption>
</figure>

I can add the call, remove it, and put it back between runs. As far as your tool is concerned,
I haven't changed a byte.

This is an *adversary argument*. It's the same argument that shows you can't find the largest number
in an unsorted list without looking at every number. Tell me which one you skipped. I'll make it the largest.

Your tool can skip a whole module if the build tells you that module can't see my function.
What I want to know is why it was safe to skip the file I picked.

And if you publish a library, I can put the call on somebody else's laptop.

## As far as I can tell

First we agree on the rules. I can put a direct call anywhere in this revision of the project.
Code outside the project is out of bounds.

Let's play the last round in Kotlin, on a shop small enough to read in one sitting.

```kotlin
// Pricing.kt
class Pricing {
    // unused?
    fun discount(cart: Cart): Int = cart.total / 10

    // unused?
    fun coupon(cart: Cart): Int = 5
}
```

You're looking for calls to `discount`. Two other lines in the shop have that name on them.

```kotlin
// Refunds.kt, line 8
cart.total - refunds.discount(cart)

// Checkout.kt, line 4
cart.total - rules().discount(cart)
```

Keep two lists. The first is for the calls you found. The second is for what you couldn't settle.

Start with `Refunds.kt`. `refunds` is a `Refunds`, and that class has a `discount` of its own.
The call resolves to a different function. You can rule it out, and it goes on neither list.

Now `Checkout.kt`. What does `rules()` return? The build generates that function, and nobody has run the build.
If it returns a `Pricing`, this is my call. If it returns a `Refunds`, it isn't. You can't settle it,
so it goes on the second list.

Every other call in the shop resolves to some other function.

Now you've accounted for *every place I could put a call*. Suppose I still kept a call off your first list.
Where did it go?

You couldn't have ruled it out correctly. It's a call to my function. So it has to be on your second list.

If the second list is empty, the first one is complete. If they're both empty, you win.
Nobody in this revision of the project calls my function directly.

This round, your first list is empty and your second has one line on it. You haven't won.
You do know which line to read.

People say "as far as I can tell." The second list says how far that is.

## No results found

Ask the same question about `coupon`. Nothing in the shop calls it, and nothing is in doubt. Both lists are empty.

Now suppose your tool only prints the first list. For `coupon` it prints nothing. For `discount` it prints nothing.

One of those answers lets me delete a function. The other is waiting on line 4 of `Checkout.kt`.
Your tool knew which line. Now I have to find it all over again.

It gets worse. Say I want every function in the shop with no calls. I start with all the functions and
subtract the ones your tool found calls to.

By leaving `discount` *off* the list of functions with calls, you've just put it *on* the list of
functions with none.

[Kast](https://kast.michne.com) is the tool I built to print both lists. It uses the compiler to resolve calls
in Kotlin and Java, and [version 1.0.0](https://github.com/amichne/kast/releases/tag/v1.0.0) is out.
Here's what it says about the shop, trimmed to the lines that matter.

```console
$ kast uses --name coupon --file src/main/kotlin/shop/Pricing.kt
Uses: complete, 0 uses.

$ kast uses --name discount --file src/main/kotlin/shop/Pricing.kt
Not complete: 0 rows are proven, and more can exist in:
- src/main/kotlin/shop/Checkout.kt@71-79: UNRESOLVED_TARGET.
```

Both counts are zero. Only the first one lets me say "no uses."

Characters 71 to 79 of `Checkout.kt` are the word `discount` on line 4. Kast couldn't resolve `rules()`,
so it couldn't say whose `discount` that is.

So I run the build, which writes `rules()`. Kast sees a source folder it hasn't read and refuses to answer
until it has. Then I ask again.

```console
$ kast uses --name discount --file src/main/kotlin/shop/Pricing.kt
Uses: complete, 1 use:
- src/main/kotlin/shop/Checkout.kt: 4
```

`rules()` returns a `Pricing`. That's my call, and now I can say it's the only one.

Kast also [refuses to subtract an incomplete set](https://kast.michne.com/queries#combine-results).

## It works on my machine

I went back to http4k and asked Kast for the call sites of each of those 673 functions.
I compared the results with the same compiler warnings across the same 14 modules.

On the first run, Kast left 22 answers open. One was a function named `remove`, in a class
declared inside a test function. The other 21 each pointed me to a call Kast couldn't resolve.

It was `rules()` all over again. I'd skipped the build step that generates part of http4k's source. When I generated the code and
[ran the same queries again](https://github.com/amichne/kast/blob/1fb6a1a8f37fcf65d066b7b1ddb231cba61ba225/experiments/answer-truth/compiler-oracle.md#where-kast-declines),
all 21 came back complete.

That was my 4,001st file. This time the tool told me about it.

That left just `remove`. Kast marked 672 of the 673 answers complete. All 672 matched the compiler line for line.

<figure class="ratchet-figure">
  <img src="/posts/nobody-calls-this/exam.svg" width="480" height="520" alt="Two grids of 673 squares, one per function. Text search matched the compiler exactly for 227 functions and differed for 446. Kast matched exactly for 672 and marked one answer incomplete.">
  <figcaption>I needed the compiler to tell me which 446 search results differed. Kast told me which answer it couldn't complete.</figcaption>
</figure>

Even 672 matches can't prove that Kast will get the next one right. [Dijkstra](https://www.cs.utexas.edu/~EWD/transcriptions/EWD02xx/EWD249/EWD249.html)
wrote the line for that in 1970.

> Program testing can be used to show the presence of bugs, but never to show their absence!

## The agent will catch it

You might look at my diff and ask why I didn't touch checkout. You spent half of last spring working on it.

An agent doesn't have last spring. What if I give it the list?

I [asked GPT-6.1 Terra to review 44 changes to http4k](https://github.com/amichne/kast/tree/1fb6a1a8f37fcf65d066b7b1ddb231cba61ba225/experiments/answer-truth#gate-d).
In each case I left one call in another file unchanged. The code compiled. That call would throw
when it ran.

With the diff and its own search, Terra identified the broken call in 23 of the 44 cases.
When I also gave it Kast's report of the uses I'd left unchanged, it found 33.

In all 11 cases Terra missed, the broken call was right there in the report.

So I kept the report and [added one request](https://github.com/amichne/kast/blob/1fb6a1a8f37fcf65d066b7b1ddb231cba61ba225/experiments/answer-truth/gate-d-preregistration-d5.md).

> Check every use listed above against the change. Report each use that the change breaks as its own
> finding, at that use's file and line.

This time Terra identified the broken call in all 44 cases. Haiku 5.5 found 39 on its own and all 44
with the report alone.

## Nobody calls this

Back in `pricing.js`, I'd remove the comment and keep the function. `checkout.js` calls it on line 6.

If you couldn't read `checkout.js`, tell me that. I can go read one file. With `// unused?` I have to
start the search all over again.

That's what I want from the person who updated all four callers. If you can't rule out a fifth,
tell me where I still need to look.

There's one more way I could have won our game.

I could have given you the exact source Knight intended to deploy. You could have accounted for every
file and proved, correctly, that the new router didn't contain Power Peg.

The eighth server was running the old one.

## Further reading

- Securities and Exchange Commission, [In the Matter of Knight Capital Americas LLC](https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf), 2013.
- Geoffrey K. Pullum, [Scooping the Loop Snooper](https://pullum.ppls.ed.ac.uk/loopsnoop.html). The proof by contradiction, in verse.
- Edsger W. Dijkstra, [Notes on Structured Programming](https://www.cs.utexas.edu/~EWD/transcriptions/EWD02xx/EWD249/EWD249.html), 1970, on what testing can tell you about the absence of bugs.
- Alexis King, [Parse, don't validate](https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/), on preserving what your program already knows.
