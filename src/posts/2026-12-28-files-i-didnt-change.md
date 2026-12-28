---
title: "Files I Didn't Change"
description: "I owe you $20. Would you mind approving this pull request?"
date: 2026-12-28
layout: post.njk
tags: ["Kotlin", "code review", "AI", "Kast"]
permalink: /posts/files-i-didnt-change/
kastFigures: true
---

I owe you $20.

Would you mind approving this pull request?

```diff
-fun transfer(from: Account, to: Account, dollars: Int) {
+fun transfer(to: Account, from: Account, dollars: Int) {
     from.balance -= dollars
     to.balance += dollars
 }
```

The rest of our payments API takes the destination first, so I made `transfer` match.

That's the whole diff. It compiles. The tests pass.

Here's the test.

```kotlin
@Test
fun testTransfer() {
    val mine = Account(100)
    val yours = Account(100)

    transfer(from = mine, to = yours, dollars = 20)

    assertEquals(80, mine.balance)
    assertEquals(120, yours.balance)
}
```

It checks both balances. It uses named arguments, so `from = mine` means the same thing on both sides of the
diff.

`Settlement.kt` doesn't use named arguments.

```kotlin
fun payYouBack(mine: Account, yours: Account) {
    transfer(mine, yours, 20)
}
```

Both parameters are an `Account`, so the old call still compiles. The first argument is now `to`. When
`payYouBack` runs, you pay me $20.

Now I owe you $40.

{% kastFigure "transfer" %}

The bug is in `Settlement.kt`. Why would you open it? I didn't change it.

## The missing tab

If you write Kotlin for a living, you probably ran **Find Usages** on `transfer` a few paragraphs ago. That's
the right move. I want whoever reviews the pull request to do that for every declaration I changed. That goes
for an agent, too.

GitHub already shows the calls I edited, under *Files changed*. The tab I want next to it shows the uses I
left alone.

[Kast](https://kast.michne.com/) answers questions about Kotlin and Java code from the terminal, for you, your
CI job and your coding agent. Here's [my version of that tab](https://kast.michne.com/review-changes).

```bash
kast affected --base main
```

Kast starts from the changed lines, takes the declarations around them, and lists every use of those
declarations outside the diff. That includes callable references like `::transfer` and uses through a
supertype. Here it lists two.

```kotlin
// Settlement.kt, production
transfer(mine, yours, 20)

// TransferTest.kt, test
transfer(from = mine, to = yours, dollars = 20)
```

Both lines call the function I changed. Only one is wrong. The reviewer decides which one. Kast makes sure the
reviewer sees both.

## Which `get` did I call?

`rg transfer` would have found both of those lines. Now suppose I change `AccountStore.get`. Does this line
call it?

```kotlin
val account = accounts[id]
```

`id` is an `AccountId`. That doesn't settle it. If `accounts` is a `Map<AccountId, Account>`, the line calls
`Map.get`. If it's an `AccountStore` with an `operator fun get(id: AccountId)`, it calls mine.

Either way, the word `get` isn't on the line. Some Kotlin calls never show their function's name.

{% kastFigure "syntax" %}

The language fixes that syntax, so Kast can list every place that could call `get`, brackets included. Then
the compiler decides which `get` each one calls.

You can ask a language model to guess which `get` I called. I’d like to ask the compiler that built my code.

The first time you ask Kast a question, [it starts a copy of IntelliJ](https://kast.michne.com/how-it-works)
with no window, imports your Gradle build as it is, and indexes the source. On http4k, on a cloud machine with
4 processors, that took about 5 minutes. After that, the project stays open, and the median answer took about
a third of a second.

## Two empty lists can mean opposite things

I left out a line.

```kotlin
val accounts = loadAccounts()
val account = accounts[id]
```

Suppose the build generates `loadAccounts()` and I haven't run it yet. `AccountStore` also has a `clear()`
method. Every other line in the project is already ruled out as a use of either method.

I ask Kast for the uses of each one. Both lists are empty.

The list for `clear` is *complete*. Whatever `loadAccounts()` returns, brackets can't call `clear`. Nothing in
this build uses it, and Kast exits with status 0.

The list for `get` is *not complete*. Kast names `accounts[id]` as a place it couldn't resolve, and exits with
status 10. That zero isn't an answer yet.

So I run the build. `loadAccounts()` returns an `AccountStore`. Now `get` has one use, and I haven't changed a
character of `accounts[id]`.

{% kastFigure "accounts" %}

A text search shows the same empty screen in both cases. Kast tells you which case you're in, and so does its
exit status, so a script can act on it. [Here's what it takes to prove a list
complete](/posts/nobody-calls-this/#an-empty-second-list-makes-the-first-list-exact).

In review, that cuts both ways. A list marked not complete with `Settlement.kt` on it is enough to reject my
pull request. An empty list marked not complete is no reason to approve it.

A [complete list](https://kast.michne.com/answers) covers exactly the source in the Gradle build that Kast
imported, as the compiler resolves it. If you call my library from your project, I can't see that call from
mine.

## What the agent missed

If I put `Settlement.kt` in front of an agent, will it tell you that you're about to pay me?

I tested this on [44 changes to
http4k](https://github.com/amichne/kast/tree/b26b268fa159cfe8abebf4be05195aa28242d1b6/experiments/answer-truth#gate-d).
Each change added a parameter with an unpleasant default.

```kotlin
strict: Boolean = error("strict is required")
```

I passed `strict = true` everywhere except at one call in another file. Kotlin lets you omit an argument that
has a default, so the forgotten call compiles. It throws when it runs.

One of my 44 edits also broke a second declaration and didn't compile. I kept it in the test.

I asked GPT-6.1 Terra to review each change. "Existing callers could throw" leaves me to find the caller, so I
[counted a
review](https://github.com/amichne/kast/blob/b26b268fa159cfe8abebf4be05195aa28242d1b6/experiments/answer-truth/gate-d-preregistration.md#scoring)
only if it pointed to the call, or named the enclosing function along with its file or class. I wrote down
each run's cases, prompts and scoring before it started.

{% kastFigure "reviews" %}

The list gave Terra the file and line for all 44 calls. It still missed 11. An earlier run on the same changes
had shown the same gap, so I [added two
sentences](https://github.com/amichne/kast/blob/b26b268fa159cfe8abebf4be05195aa28242d1b6/experiments/answer-truth/gate-d-preregistration-d5.md).

> Check every use listed above against the change. Report each use that the change breaks as its own finding, at that use's file and line.

I wrote that request after seeing these 44 changes, so they aren't a fresh test of it. The counts come from a
later run that compared all three conditions side by side.

Terra's runs used a development build of Kast from before 1.0. Haiku 5.5 reviewed the same changes in three
runs, the last with Kast 1.0.2. It found 39 to 43 of the calls on its own, 43 or 44 with the list, and all 44
each time with the list and the request.

`kast affected` ends its report with the same request, worded for a diff. The skill that `kast agent install`
adds for Claude Code, Codex, GitHub Copilot and Pi tells your agent to follow it. Your agent runs the same
commands you do.

You can score 44 of 44 on this test and still be an annoying reviewer. Asking me to fix both calls to
`transfer` would do it.

## About that $20

Here's the comment I'd like you to leave on my pull request.

> `Settlement.kt:2` now transfers $20 out of my account and into yours. Could you add a test for `payYouBack` before I approve this?

I copied `testTransfer`, called the copy `testPayYouBack`, and changed one line.

```diff
-    transfer(from = mine, to = yours, dollars = 20)
+    payYouBack(mine, yours)
```

```text
expected: <80> but was: <120>
```

The line I took out of the new test is exactly the one I need in `Settlement.kt`.

```kotlin
transfer(from = mine, to = yours, dollars = 20)
```

Both tests pass. You get your $20.

One last thing. A test that checked only the total would have passed before the fix and after it. We had $200
between us the whole time. It was just on the wrong side.
