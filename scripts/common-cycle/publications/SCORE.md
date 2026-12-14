# COMMON CYCLE

SCORE

### 01 PARAMETERS

$$k=4,\quad n=11,\quad m=2$$

$$\tau=\frac12\,\mathrm{s}$$

### 02 STRUCTURE

$$\begin{aligned}M&=2^{k+1}-1\\N&=2^n\\q&=2^{-m}\end{aligned}$$

$$b\in\{2,3,\ldots,M+1\}$$

$$T_b=b\tau,\qquad r_b=\frac{b}{M+1}$$

### 03 TIME

2027-01-01T00:00:00Z

$t$: elapsed SI seconds from the time origin.

$$T_c=\tau\operatorname{lcm}(2,3,\ldots,M+1)$$

### 04 PHASE

$$p_b(t)=\begin{cases}\dfrac{t\bmod T_b}{T_b},&0\leq t<T_c\\[6pt]0,&\text{otherwise}\end{cases}$$

$$\theta_b(t)=2\pi p_b(t)$$

### 05 VISUAL

$$\boldsymbol{V}_b(t)=r_b\begin{pmatrix}\sin\theta_b(t)\\-\cos\theta_b(t)\end{pmatrix}$$

Concentric circles of radius $r_b$, each with a point at $\boldsymbol{V}_b(t)$.

Positive $x$ rightward, positive $y$ downward.

### 06 AUDIO

$$E(x)=\begin{cases}\sin^2(\pi x),&0\leq x\leq1\\0,&\text{otherwise}\end{cases}$$

$$S_b(t)=E\left(\frac{p_b(t)}q\right)\sin(N\theta_b(t))$$

$$S(t)=\frac1M\sum_{b=2}^{M+1}S_b(t)$$
