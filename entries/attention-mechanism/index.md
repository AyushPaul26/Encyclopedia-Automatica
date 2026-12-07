When you read the sentence *"The trophy didn't fit in the suitcase because it was too big"*, you know that *it* means the trophy. To work that out, you glance back at earlier words and weigh which ones matter. An attention mechanism lets a neural network do the same thing.

## The problem it solved

Early neural translation systems used a [recurrent neural network](entry:recurrent-neural-network) to read a whole sentence and squeeze it into a single fixed-size vector, then generate the translation from that vector alone. Long sentences didn't fit: details from the beginning were lost by the end.

In 2014, Dzmitry Bahdanau, Kyunghyun Cho and Yoshua Bengio let the decoder look back at *every* word of the source sentence at each step, and learn how much weight to give each one. Translation of long sentences improved sharply, and the learned weights turned out to line up neatly with which source words each output word was translating.

## How it works

Each word is represented by an [embedding](entry:embedding), a list of numbers. From it, the network computes three vectors:

- a **query**: what this word is looking for;
- a **key**: what this word offers to others;
- a **value**: the information it passes along if chosen.

To update one word, attention compares its query with every key using a dot product, turns the scores into weights that sum to one with a softmax, and takes the weighted average of the values:

```
Attention(Q, K, V) = softmax(Q Kᵀ / √d) V
```

The division by `√d` (the square root of the vector size) keeps the scores from growing so large that the softmax picks a single word and ignores the rest.

## Attention is all you need

In 2017, a team at Google showed that a model built *only* from attention layers, with no recurrence at all, translated better and trained much faster, because every word can be processed in parallel. They called it the [transformer](entry:transformer). When a sequence attends to itself, it is called [self-attention](entry:self-attention); running several attention computations side by side, each free to focus on different relationships, is called multi-head attention.

Nearly every [large language model](entry:large-language-model) today is a stack of transformer layers.

## Limits

Standard attention compares every word with every other word, so its cost grows with the square of the sequence length. A great deal of research goes into making long contexts cheaper. The attention weights are also tempting to read as an explanation of what a model "thinks", but researchers disagree about how far they can be trusted for that.
