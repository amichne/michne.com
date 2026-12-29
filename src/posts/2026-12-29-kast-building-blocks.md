---
title: "Kast Building Blocks: Who Calls Both?"
description: "Which functions call charge and refund? Which of those have no direct test? And who calls those? Keep the answer long enough to ask the next question."
date: 2026-12-29
layout: post.njk
tags: ["Kotlin", "testing", "Kast"]
permalink: /posts/kast-building-blocks/
kastFigures: true
kastBuilder: true
---

I'm changing what happens when a refund fails.

You ask me which functions can also charge the customer. I look up the callers of `charge`, look up the
callers of `refund` and give you the two names that appear on both lists.

```text
exchangeItem
repriceOrder
```

“Do we have a test for each of those?”

I go back to my editor and type `exchangeItem`.

That's a funny thing to have to do. A minute ago my editor knew exactly which `exchangeItem` I meant.
I copied its name into a comment, and now I'm using the name to find the function again.

I'd like the answer to my first question to be the starting point for my second.

## Two names on both lists

Here's a small shop. Four functions call `charge`. Four call `refund`. Two call both.

One of the tests, `repricesOrder`, calls `repriceOrder` directly. No test calls `exchangeItem`
directly. So if I take the two functions we started with and subtract the functions our tests call,
I should have one left.

Try selecting **Follow callers** below. The graph will show you the four functions. Select **Intersect
with refunders** and you'll see the two I pasted into the review. The last step takes one away.

{% include "kast-builder.njk" %}

Now pick **Who calls it?** Two more names, `postExchange` and `supportSwap`. I'd have remembered
the first one. I'd have missed the second.

You can get there another way. Reset the example, save the answer, then add **Follow**. This time the
first step takes the set you just saved. You get the same two callers.

That's the part I care about. I can stop to look at an answer without losing my place.

## What I saved

[Kast](https://kast.michne.com/) answers questions about Kotlin and Java code. I built the example
above around one of its commands, `kast recipe collect`.

Try opening `refunders` under **Saved sets**. Here's the whole query behind that button.

```bash
kast recipe collect --name refund --in payments \
  --kind function --relation callers
```

It prints the callers. It also prints a reference after `Result:`. I can keep that reference in a shell
variable called `refunders`. The second query can then use the first one's answer. I'll save its result as `both`.

```bash
kast recipe collect --name charge --in payments \
  --kind function --relation callers \
  --intersect "$refunders"
```

Suppose I have two overloads of `exchangeItem`. One calls `charge`. The other calls `refund`.
If I compare the names, `exchangeItem` makes the list. If I compare the declarations, neither does.

That's why the thing I saved matters. The set still knows which overload made each call. In this shop
there's just one `charge` and one `refund`. If your project has several, `--name` starts with all the
matches. You can [pick one with `--ref`](https://kast.michne.com/shared-callers).

There's a limit to what I learned, too. Here's a function that makes both lists.

```kotlin
fun adjust(difference: Int) {
    if (difference > 0) charge(difference)
    if (difference < 0) refund(-difference)
}
```

How many times would you have to call `adjust` to see both calls run?

At least twice.

## Change one line

I got the other saved set, `tested`, by starting at the functions in the `orders` test source set
and following their calls in the other direction.

```bash
kast recipe collect --all --kind function --in orders \
  --source-set test --relation callees
```

Now I have three sets to play with. Keep the callers of `charge` as the starting point. Change just
one of the last two steps.

{% include "kast-variants.njk" %}

Replace `--intersect "$refunders"` with `--minus "$refunders"` and I get `retryPayment`. It charges
the customer, doesn't issue a refund and has no direct test call. Use `--union` instead and
`settleDispute` joins the list along with `exchangeItem`. Change the last subtraction in the original
query to an intersection and I get `repriceOrder`, the one with a direct test call.

I never had to teach Kast what a refund is. Here's the whole vocabulary I used.

- **Pick** a set. A name, an exact reference, a directory or a saved result will do.
- **Follow** a relation. The example has callers and callees. Kast also has references,
  implementations, inheritors, overrides, supers and type uses.
- **Filter** the current set. Try keeping only public functions. In this example `repriceOrder` is internal.
- **Combine** the current set with a saved one. Keep the overlap, take either set's members or subtract one from the other.

The order matters. If I filter for public functions and then follow callers, I can get private callers
of public functions. Reverse those two steps and I get public callers, including callers of private
functions.

A fifth operation ends the query. For example, I can take every declaration in `legacy`, find its
references in `app` and ask for the file and line of each one.

```bash
kast recipe collect --all --in legacy --source-set main \
  --relation references --relation-in app \
  --relation-source-set main --output occurrences
```

I can open those lines in my editor. I can't ask for the callers of a line number.

There's a useful distinction here if you're giving a coding agent access to Kast. For three hops
back through callers, `kast walk --ref "$ref" --relation callers --depth 3` gives it a set it can
use again. For [uses through an interface](https://kast.michne.com/implementations#include-calls-through-the-interface),
`kast uses --ref "$ref" --dispatch` gives it a report to read. To check the shape of a new query
before starting the engine, the agent can run `kast query plan` with the proposed flags.

I like the analogy to function composition. Each operation accepts the value the last one returned.
The operations themselves look a lot like relational algebra. In the example above I can pick
any two caller sets, intersect them and feed the result straight back into the same operation.

## The test I hid from you

Go back to [the example](#builder), hit **Reset** and make `repricesOrder` a Java test.

That test still calls `repriceOrder`. Kast can't follow the outgoing calls of that Java method.
Open `tested`. You'll see two functions where you saw three before. The plus sign means there could be more.

If I went ahead and subtracted those two, I'd tell you that `repriceOrder` needed a test.
You could point at the test. I just showed it to you.

That's why Kast [refuses to subtract an incomplete set](https://kast.michne.com/queries#combine-results).
Intersection can still give me useful evidence. If a function appears on both lists, finding another
entry tomorrow won't take it off either one. Subtraction depends on the entries I might have missed.

In [Nobody Calls This Function](/posts/nobody-calls-this/#an-empty-second-list-makes-the-first-list-exact)
I kept a second list of open questions. Here's what happens to that list when I use one answer to build
another. The next question inherits it.

## Tomorrow's answer

A saved set lasts ten minutes by default. Edit the source or restart the host and it expires sooner.

That's inconvenient. The first thing I'm going to do with the answer is edit the source. I'd like to
write the missing test and ask the same question again.

So I keep the question in Git. Here's `both-ways-untested.sh`. It takes the two saved sets from above
and puts them together in Bash. I've limited the callers on both sides to production code in `orders`.
The tests come from that module's `test` source set, including any helpers there.

```bash
#!/usr/bin/env bash
set -euo pipefail

save() {
  kast recipe collect "$@" --json |
    jq -er 'select(.completeness.state == "COMPLETE") | .result // empty'
}

refunders=$(save --name refund --in payments --kind function \
  --relation callers --relation-in orders --relation-source-set main)

tested=$(save --all --kind function --in orders \
  --source-set test --relation callees)

kast recipe collect --name charge --in payments --kind function \
  --relation callers --relation-in orders --relation-source-set main \
  --intersect "$refunders" --minus "$tested" \
  --json > untested.json

jq -e '.completeness.state == "COMPLETE" and .items == []' untested.json
```

The last line is the part I'd want to see in code review. If I only checked `.items == []`, a
[partial answer with no rows](https://github.com/amichne/kast/blob/v1.0.2/packaging/tests/test-kast-recipe.py#L340-L351)
could turn the build green. The script checks completeness when it saves each set and again at the end.
It needs Bash, Kast and `jq`.

{% include "kast-rerun.njk" %}

One new call in the test source takes the last count from one to zero. The first three counts stay put.

I can also make the check pass with this test.

```kotlin
@Test
fun exchangesAnItem() {
    exchangeItem()
}
```

It would catch an exception. It wouldn't tell you whether the customer got the money back.

## The next question

In [Files I Didn't Change](/posts/files-i-didnt-change/) I used `kast affected --base main` to find
calls outside a diff. It would be nice to take the functions I changed in that diff and ask which ones
have no direct test call.

I had that on a list of things I wanted Kast to do. I can cross it off.

In [Kast 1.0.2](https://github.com/amichne/kast/blob/v1.0.2/docs/public/review-changes.mdx#which-changed-functions-have-no-direct-test-call),
the report can also give you a `Result:` reference to the changed declarations. Put it in `changed`.
Keep `tested` from the same checkout. The rest is familiar.

```bash
kast recipe collect --all --kind function --in orders \
  --source-set main --intersect "$changed" --without "$tested"
```

The reference leaves out deleted declarations. If Kast can't account for a changed file, check the
reason it gives you in place of the reference. After an edit, collect both sets again.

There are still places where I have to stop. `kast impact` gives me paths a value can take. I can't
feed a path to a step that expects a declaration. If I want to name a query and pass it arguments,
I write a shell function. And to compare yesterday's answer with today's I still have to keep both
copies of the JSON.

But suppose I send you the two names from the beginning of this post and you ask me who calls them.

This time I still have `both`.

```bash
kast recipe collect --from "$both" --relation callers
```

I didn't have to type `exchangeItem`.
