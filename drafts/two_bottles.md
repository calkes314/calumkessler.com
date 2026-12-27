[Jump to the TLDR](#tldr)

Two years ago, I watched the [Sherlock](https://en.wikipedia.org/wiki/Sherlock_(TV_series)) series for the first time. I greatly enjoyed it, but one aspect of the first episode stuck with me afterward. Would the killer's mind game actually work? Was this just a construction convenient for the plot or would biases or ingenious analysis of peoples behaviour actually give a way for the killer to pull off the stunt of winning the game four times in a row?
The game is simple: A killer has two bottles. One of them is poisoned, the other one not. They look identical, he knows which is which. He now hands one of them to you. You have to drink one, if you decline you will die with certainty.
But you can _choose_ whether to drink the one he gave you or the one he kept for himself (and he knows that).
Which one do you choose?

Before you read on, stop a moment to think about this.
Maybe he is just plain trying to kill you and gives you the poisoned bottle, so you should switch.
Or maybe he expects you to think that and keeps the poisoned bottle for himself accordingly so your switch would kill you, so you should keep.
Or maybe he expects you to think _that_, so you should switch after all.
Or maybe he expects _this_...

Clearly this process never ends, so the game has no mathematical solution. But maybe there was an interesting phenomenon behind it after all. If you assume an even level bluff (eg keep), by induction the best countermove would be an odd level bluff (switch) of one degree higher.

Before reading on, take a moment to think about what you yourself would do? Would you keep or switch? Does the choice not matter because it is pure chance, or not? And why?

## Previous ideas on this

Looking up whether there was any consensus on this problem I found most opinions on the internet could be classified into one of 3 categories:

- The game has no mathematically optimal solutions if both players are perfect rational agents, and thus is not interesting at all. It is just pure 50-50, whatever you do. Thus the content of the Episode is completely illusionary.
- Both Sherlock and the Killer are geniuses. The answer must heavily depend on who the other person is and what you can analyse about their psyche from their appearance. There is no general answer for what is the best move, but if the killer was sufficiently smart, his feat in the episode could be reproduced.
- This is just a stupid film. It is not worth thinking about whether this is actually possible, as it was clearly only included for narrative reasons and has no predictive power whatsoever.

The first one was the most prevalent one.
What baffled me is that I had found no one claiming they had tested any of these hypotheses (especially the first one) in any way. So I decided to do so, as the step from 'this game has no mathematical solution if played by two perfectly rational agents' to 'humans behave completely randomly here' is a very bold leap.
And my first test was very surprising: Of the five people I asked, _everyone_ kept the bottle I gave them. _Nobody_ switched. Maybe this would be more interesting after all than the pointless reddit-debates led me to believe.

## My results

Over the next year, I decided to look into this further in a more structured way, as a small study and played this game with basically everyone I met. Accordingly, there is a skew to the demographic (mostly young, somewhat mathsy people), but it held up just as well with people that didn't fit into that demographic as far as I tested.
Ending up with about 150 people I asked one on one, only _18_ of them switched. Thus about 80 percent of people kept, with the rest randomising (which I counted as a separate answer). A few interesting findings are:

- First of all, clearly humans are not perfectly rational beings. Even if a game is mathematically non-interesting, it probably has some interesting trends when actual humans play it.
- We intuitively assume otherwise though. Most people, especially non-mathsy ones, assumed that this game must be pure chance and that their decision did not matter at all.
- We do not like giving control about important decisions away completely. Even if it was made very clear that the opponent had the upper hand (eg adding the information that he has done this 4 times already and still lives), randomisation is chosen less than half the time. This is even more extreme with non-mathsy people.
- Obviously: Most people keep. I am not fully sure why this is though, probably some mixture of trust, Status Quo Bias and laziness ([my own thoughts on what exactly](#what-i-think-on-this-what-i-do-not-understand-yet-and-how-this-can-generalise))
- This is due to the person making the decision, not mainly the person they are talking to, while the latter probably does have small influence. The results barely changed when I strongly varied my behaviour before asking this question (eg being very confident in winning/not being confident in winning, acting insanely, ...), and two other people got similar results (one with sample size 40, only 1 switch, one with sample size 30, 8 switches)
- High level bluff guesses are very rare. Most people guess that the opponent does a second or third degree bluff, most people stop with the recursive mathematical reasoning before long. Very few people go far with this (the record is 7)

But when the conditions are changed, the answer changes as well. The most extreme changes occurred under one of two conditions:

- When I asked a person and did not give them a lot of time to think/talk to me, switch was a much more common answer (4 switches out of 10 such conversations). Three of the switches had the common trend, that the people being asked thought of the [Monty Hall Problem](https://en.wikipedia.org/wiki/Monty_Hall_problem) and remembered that switching was the better choice there, extrapolating it to be true here without thinking about whether the argument actually holds in more detail.

So interestingly in order to have the people all give the same answer, it is _better_ to give them time to think instead of pushing them for an answer immediately, in contrast to the common intuitive belief that it should be easier to predict the immediate, intuitive answer instead of the more complex, reasoned out one.
The other interesting change happened when I asked people in groups:

- When asking 15 people at once (giving them rather little time to think and not time to talk to me or each other), the answers were less uniform (4 switch one time and 2 switch another time) when the people raise their hands for their decision at once while not seeing what the others are doing (even though this effect may very well be just due to deviation in the answers of people).

This is much more extreme though when they see what the others are doing, with a group of 40 yielding 18 switches and 22 keeps (this happened at [PAIR](https://pair.camp)).
So if a lot of people decide at once, the answers get less uniform, especially if the eyes are open, since the intuitive feeling of 'at least half of us should survive' makes the results much more spread out.

So we see that humans are not perfect reasoning machines, and they tend to guess their opponent doing even level degree bluffs, most people guessing second level, with the guesses being very vaguely [exponentially distributed](https://en.wikipedia.org/wiki/Exponential_distribution).

Turning back to the original question: could the murderer actually pull off the feat of killing 4 people in a row reasonably? Assuming a 0.85 probability of keeping (as suggested by my data) gives a 52 percent chance of winning all four. So there is a greater than 1/2 probability of winning all games if you just give the other person the poisoned bottle all the time. And you need no analytical skill, let alone genius for this.
The only thing you would have had to do is to actually come up with the idea to _play this game with a few people_ and observe whether there is a trend.
A fun side note here is that in the show Sherlock ended up switching, so he would have survived in this case. But this is no real evidence toward the show-creators knowing about this trend, as him falling for the trick would have been a fun observation in a similar way.

## What I think on this, what I do not understand yet, and how this can generalise

I am not fully sure why this is the case yet, or how to generalise it.
On the one hand, it can be explained with [Status Quo Bias](https://en.wikipedia.org/wiki/Status_quo_bias)—the human bias to rather maintain the current state of affairs instead of acting, partially because this is easier and it is more difficult to blame them in this case if something goes wrong. If they take the poisoned one they were handed, they were _given_ the poisoned one by the evil killer, instead of _actively taking_ the poisoned one the killer kept for himself.
Another interesting interpretation is that people subconsciously try to minimise their expected regret when something goes wrong and it is their fault.
An interesting example for this which shows the above interpretation is [this study](https://ratio.huji.ac.il/files/dp71.pdf), where people were asked to trade their lottery ticket with someone else's. Most people did not only not want to trade, but did not trade even when offered money to do so. 
I am not sure of whether people trusting the murderer to be a good person has an impact. Some people claimed that this is why they kept (even though most later admitted they were trolling). A good step to verify this would be to play a version where the default is to switch with people.
But on the other hand this does not help me in predicting that this would happen. There is also the exact opposite effect _Action Bias_, where people tend to rather do _something_, especially if the stakes are high (eg their life is on the line), even if it is completely unnecessary. This being the prevalent bias in this situation would sound equally plausible without testing what actually happens.
I have gained some intuitive understanding of how human minds work when trying to bluff in mind games though and have become unreasonably good at [Coup](https://en.wikipedia.org/wiki/Coup_(card_game)) and similar games where you have to call whether the players bluff (even without looking at the people while they lie or knowing them well), as there are strong trends in how/on which level they bluff. I am [not fully sure](https://www.lesswrong.com/posts/4gDbqL3Tods8kHDqs/limits-to-legibility) of when which level of bluff people use exactly, even though even levels seem to be strongly prevalent (like in the Bottle Game).
Interestingly, there is some degree of usefulness to this though definitely. By giving specific suggestions (eg proposing that the other person may be lying), it is possible to set the default _degree zero bluff state_ to that proposition and a lot of times they will then in turn bluff on an even degree, which lets you glean the real answer. I cannot fully explain how to actually do this in practice either though.

## Expanding this to LLMs

All of this got me thinking: If humans have such a clear trend in their answers, might there be a similar one in LLMs as well? This seems like it is very well testable, as I found no data on this exact experiment online, so models are probably not trained on this already.
So I designed an experiment to test models of different strengths, with different prompts, personalities, and temperatures. The most interesting changes I included were:

- There being a 'normal person' persona and an 'expert psychologist' persona
- There being the normal prompt, where not taking actions means you keep, and a reversed version, where not taking action means drinking the killer's bottle. This is the case to test whether there is actually some kind of 'not take action bias' or just a skew towards taking what is given.

I [tested this across various low- and mid-tier models](https://github.com/calkes314/two-bottles-llm-biases), and also without the above variations on a smaller scale for high tier models.
The results are pretty noisy, but there are a few interesting trends.
There are a few nice trends among the lower- and mid- tier models, including a similar approximately exponential distribution for bluff-levels and awareness of the players modelling each other, but nothing stands out as especially interesting.
The most fascinating one though is that the human results are reproduced the more capable the model becomes. Small models almost always do a level one bluff. They assume the killer wants them to think that he has given them the poisoned bottle and thus _almost always switch_—the exact opposite result to the humans. The reverse framing also reverses this and higher temperature and expert personalities make the results slightly more spread out.
For mid tier models, it is much less clear. The results are almost 50-50 in some models, with neither personality changes nor temperature or reverse framing having much effect.
Due to the price of running this, I did not run the full suite for SOTA models. I did run smaller batches with Opus 4.5 and Fable 5.1 though (20 each), with the results being very human-like (0 and 1 switch). When being prompted to make predictions on what they think the most common answer for random people would be, these models were able to predict keep being the default accurately, in contrast to their displayed behaviour.
So awareness of biases making the models change behaviour strongly is also not fully the case in SOTA LLMs, while the displayed biases emerge with enough capability.

I am currently working on evaluating more stronger models on this as well and on designing a benchmark on how different models behave in this game. The article for that is coming soon.

## TLDR

In a simple asymmetrical but mathematically non-deterministic mind game, there is a very strong skew towards humans not changing the status quo and bluffing on an even degree. This stays the same when some surrounding conditions are varied, but changes when the people are asked in a group or have little time to think. Thus for manipulating them/predicting the behaviour exactly, the best thing is to isolate them and actually give them time to think, as this gives more standard results than an immediate answer.
In LLMs this trend is reversed for weak models and comes closer and closer to the human behaviour the more powerful the models become, and while awareness of this bias grows, it still persists.

If you decide or want to run this experiment or any variant of this on some people, feel free to reach out to me. I would be very happy to add additional data (including from different variants and demographics) to this study and hear about your thoughts!

![A smiling stick figure across a table, with a small bottle at his side and a larger bottle in front of you](https://calumkessler.com/images/bottle_game.png)
