Quand vous lisez la phrase *« Le trophée n'entrait pas dans la valise parce qu'il était trop grand »*, vous savez que *il* désigne le trophée. Pour le comprendre, vous revenez sur les mots précédents et vous jugez lesquels comptent. Un mécanisme d'attention permet à un réseau de neurones de faire la même chose.

## Le problème qu'il a résolu

Les premiers systèmes de traduction neuronale utilisaient un [réseau de neurones récurrent](entry:recurrent-neural-network) pour lire toute une phrase et la comprimer en un seul vecteur de taille fixe, puis produisaient la traduction à partir de ce seul vecteur. Les longues phrases n'y tenaient pas : les détails du début étaient perdus à la fin.

En 2014, Dzmitry Bahdanau, Kyunghyun Cho et Yoshua Bengio ont permis au décodeur de regarder *chaque* mot de la phrase source à chaque étape, et d'apprendre quel poids donner à chacun. La traduction des longues phrases s'est nettement améliorée, et les poids appris correspondaient remarquablement aux mots sources que chaque mot produit traduisait.

## Comment ça marche

Chaque mot est représenté par un [plongement](entry:embedding), une liste de nombres. Le réseau en calcule trois vecteurs :

- une **requête** (query) : ce que ce mot cherche ;
- une **clé** (key) : ce que ce mot offre aux autres ;
- une **valeur** (value) : l'information qu'il transmet s'il est choisi.

Pour mettre à jour un mot, l'attention compare sa requête à chaque clé par un produit scalaire, transforme les scores en poids dont la somme vaut un grâce à une fonction softmax, puis fait la moyenne pondérée des valeurs :

```
Attention(Q, K, V) = softmax(Q Kᵀ / √d) V
```

La division par `√d` (la racine carrée de la taille des vecteurs) empêche les scores de devenir si grands que la softmax ne retienne qu'un seul mot.

## L'attention suffit

En 2017, une équipe de Google a montré qu'un modèle construit *uniquement* de couches d'attention, sans aucune récurrence, traduisait mieux et s'entraînait beaucoup plus vite, car tous les mots peuvent être traités en parallèle. Elle l'a appelé le [transformeur](entry:transformer). Quand une séquence porte attention à elle-même, on parle d'[auto-attention](entry:self-attention) ; faire plusieurs calculs d'attention côte à côte, chacun libre de se concentrer sur des relations différentes, s'appelle l'attention multi-têtes.

Presque tous les [grands modèles de langage](entry:large-language-model) actuels sont des empilements de couches de transformeur.

## Limites

L'attention standard compare chaque mot à tous les autres : son coût croît donc avec le carré de la longueur de la séquence. Beaucoup de recherche vise à rendre les longs contextes moins coûteux. Il est aussi tentant de lire les poids d'attention comme une explication de ce que « pense » le modèle, mais les chercheurs ne s'entendent pas sur la confiance qu'on peut leur accorder.
