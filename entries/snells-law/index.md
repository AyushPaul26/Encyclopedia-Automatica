When a ray of light passes from air into water, it changes direction at the surface. This bending is called **refraction**. Snell's law tells us exactly how the angles on the two sides of the boundary are related. It is one of the basic rules used to understand lenses, prisms and optical fibres.

## The law

The equation is

$$
n_1\sin\theta_1 = n_2\sin\theta_2
$$

Here, \(n_1\) and \(n_2\) are the refractive indices of the first and second materials. The angles \(\theta_1\) (incidence) and \(\theta_2\) (refraction) are measured from the **normal**: an imaginary line perpendicular to the surface at the point where the ray meets it. They are not measured from the surface itself.

The refractive index describes how fast light travels in a material compared with vacuum:

$$
n = \frac{c}{v}
$$

In this definition, \(c\) is the speed of light in vacuum and \(v\) is its speed in the material. A larger refractive index means light travels more slowly in that material. For ordinary transparent materials, air has an index close to 1.00 and water is about 1.33. The [HyperPhysics refraction notes](https://hyperphysics.phy-astr.gsu.edu/hbase/geoopt/refr.html) describe the index and the angle relationship.

## A worked example

Imagine a ray travelling from air (\(n_1 = 1.00\)) into water (\(n_2 = 1.33\)). It arrives at an angle of \(30^\circ\) to the normal. Substitute the values:

$$
1.00\sin 30^\circ = 1.33\sin\theta_2
$$

Since \(\sin 30^\circ = 0.5\),

$$
\sin\theta_2 = \frac{0.5}{1.33} \approx 0.376
$$

Taking the inverse sine gives \(\theta_2 \approx 22.1^\circ\). The refracted ray is closer to the normal than the incoming ray. This is what happens when light enters a material with a higher refractive index.

The angles and indices must refer to the same boundary, and both angles must be measured from the normal. Keeping those two details straight avoids many common mistakes.

## Total internal reflection

Refraction also explains **total internal reflection**, the effect that keeps light inside an optical fibre. It can happen only when light travels from a material with a higher refractive index \(n_1\) towards one with a lower index \(n_2\).

As the angle of incidence increases, Snell's law predicts a larger refracted angle. At one particular incident angle, the refracted ray travels along the boundary: its angle is \(90^\circ\). This incident angle is called the **critical angle**, \(\theta_c\). Setting \(\theta_2 = 90^\circ\) in Snell's law gives

$$
\sin\theta_c = \frac{n_2}{n_1}
\qquad (n_1 > n_2)
$$

For angles greater than the critical angle, no refracted ray travels into the second material; the light is reflected back inside the first. This is total internal reflection. For water (about 1.33) meeting air (about 1.00), the critical angle is approximately \(48.6^\circ\). The [HyperPhysics explanation](https://hyperphysics.phy-astr.gsu.edu/hbase/phyopt/totint.html) describes the condition and its use in fibre optics.

## Why the ray bends: Fermat's principle

Snell's law can also be understood through **Fermat's principle**. In its familiar form, the principle says that light follows a path for which the travel time is stationary (often the least-time path) between two points. Light moves at different speeds in different materials, so the quickest route need not be a straight line.

Picture a lifeguard running along a beach and then swimming to a person in the water. Running is faster than swimming. The lifeguard should not necessarily head straight towards the swimmer: running a little farther along the beach can reduce the slower distance through water. The best route bends at the shoreline. The same trade-off between distance and speed produces the angles in Snell's law. Michael Fowler's [notes on Fermat's principle](https://galileoandeinstein.phys.virginia.edu/7010/CM_03_FermatLeastTime.html) derive the refraction law from travel time.

## A short history

The mathematical idea is older than the name. In the late tenth century, the scholar **Ibn Sahl** described a geometrical relation between incident and refracted rays while studying how to design lenses. Len Berggren's entry in the *Biographical Encyclopedia of Astronomers* explains that his relation, rewritten in modern trigonometric notation, is equivalent to the law of refraction.

In Europe, **Thomas Harriot**'s surviving papers suggest that he had found the sine relation before publishing anything on it; his optical notes remained unpublished. **Willebrord Snell** circulated a manuscript containing the law in 1621, but did not publish it during his lifetime. **René Descartes** was the first to publish the sine law, in 1637. The law is commonly named after Snell, while its earlier history includes Ibn Sahl and Harriot. Ronald Fishman's historical study in *Archives of Ophthalmology* discusses these overlapping discoveries and publication dates.

## Where it is used

- **Lenses:** predicting how rays bend helps determine where an image forms.
- **Prisms:** refraction separates and redirects light.
- **Optical fibres:** total internal reflection guides light along a thin glass or plastic core.
- **Vision and cameras:** the eye and camera lenses use refraction to focus images.

Snell's law is a compact rule, but it connects a simple observation—a ray changes direction at a boundary—to the design of many everyday optical devices.
