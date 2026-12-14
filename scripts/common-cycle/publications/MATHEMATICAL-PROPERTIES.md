# COMMON CYCLE

MATHEMATICAL PROPERTIES

## 01 — Definitions and common scale

Let $b\in B=\{2,3,\ldots,M+1\}$ and $t$ be elapsed SI time.

$$
\begin{aligned}
k&=4,& n&=11,& m&=2,& \tau&=\tfrac12\,\mathrm{s},\\
M&=2^{k+1}-1=31,& N&=2^n=2048,& q&=2^{-m}=\tfrac14.
\end{aligned}
$$

$$
T_b=b\tau,\qquad r_b=\frac{b}{M+1},\qquad
f_b=\frac{N}{T_b},\qquad D_b=qT_b.
$$

$$
C=Nq=512,\qquad L=\operatorname{lcm}(B),\qquad T_c=\tau L.
$$

Define the zero-extended pulse and periodic signals:

$$
y(x)=\begin{cases}
\sin^2(\pi x)\sin(2\pi Cx),&0\le x\le1,\\
0,&\text{otherwise},
\end{cases}
$$

$$
\widetilde p_b(t)=\frac{t\bmod T_b}{T_b},\qquad
\widetilde S_b(t)=y\left(\frac{\widetilde p_b(t)}q\right),\qquad
\widetilde S(t)=\frac1M\sum_{b\in B}\widetilde S_b(t).
$$

The finite composition uses these signals on $[0,T_c)$ and zero elsewhere; its phases are zero outside that interval. The tilde denotes periodic extension.

$$
\frac{T_{\max}}{T_{\min}}=\frac{r_{\max}}{r_{\min}}
=\frac{f_{\max}}{f_{\min}}=\frac{D_{\max}}{D_{\min}}=2^k=16.
$$

$$
\begin{aligned}
1\,\mathrm{s}&\le T_b\le16\,\mathrm{s},&1/16&\le r_b\le1,\\
128\,\mathrm{Hz}&\le f_b\le2048\,\mathrm{Hz},&\tfrac14\,\mathrm{s}&\le D_b\le4\,\mathrm{s}.
\end{aligned}
$$

## 02 — Constant tangential speed

On the interior of the performance interval, differentiation gives the unit tangent $(\cos(2\pi\widetilde p_b),\sin(2\pi\widetilde p_b))$ times $2\pi r_b/T_b$. Thus

$$
\boldsymbol V_b(t)=r_b\begin{pmatrix}\sin(2\pi\widetilde p_b(t))\\-\cos(2\pi\widetilde p_b(t))\end{pmatrix},
\qquad
\|\boldsymbol V_b'(t)\|=\frac{2\pi r_b}{T_b}
=\frac{2\pi}{(M+1)\tau}=\frac\pi8\,\mathrm{s}^{-1}.
$$

The speed is measured in outer radii per second. Multiplication by the displayed outer radius gives screen speed. At either endpoint the finite trajectory has a moving and a stationary side, so its two-sided velocity does not exist.

## 03 — Period–frequency duality

$$
T_b f_b=N,\qquad f_b=\frac{4096}{b}\,\mathrm{Hz},\qquad
\frac{f_i}{f_j}=\frac{T_j}{T_i}=\frac ji.
$$

The carrier frequencies form a segment of the subharmonic series of 4096 Hz.

$$
b=2^j\ (1\le j\le5)\quad\Longrightarrow\quad f_b=2^{12-j}\,\mathrm{Hz}.
$$

These frequencies describe the carriers. Gating and the envelope also contribute to the spectrum.

## 04 — Temporal similarity

For elapsed time $u$ within a rotation,

$$
\widetilde S_b(t)=y(u/D_b),\qquad u=t\bmod T_b.
$$

$$
\frac{D_b}{T_b}=q,\qquad f_bD_b=Nq=C=512.
$$

## 05 — Continuity and boundary jumps

As $x\to0^+$,

$$
\sin^2(\pi x)=\pi^2x^2+O(x^4),\qquad
\sin(2\pi Cx)=2\pi Cx+O(x^3),
$$

$$
y(x)=2\pi^3Cx^3+O(x^5),\qquad y(1-x)=-y(x)\quad(0\le x\le1).
$$

$$
y(0)=y(1)=y'(0)=y'(1)=y''(0)=y''(1)=0.
$$

$$
y'''(0^+)=y'''(1^-)=12\pi^3C,\qquad y'''(0^-)=y'''(1^+)=0.
$$

$$
y\in C^2(\mathbb R)\setminus C^3(\mathbb R).
$$

Here the third derivatives at boundaries denote one-sided limits. Under time scaling, the onset jump is $+J_b$ and the offset jump is $-J_b$, where

$$
J_b=\frac{12\pi^3C}{D_b^3}=\frac{3{,}145{,}728\pi^3}{b^3}\,\mathrm{s}^{-3},\qquad
\frac{J_i}{J_j}=\left(\frac ji\right)^3.
$$

$$
\frac{J_2}{J_{32}}=2^{3k}=4096.
$$

Both the finite and periodic individual signals are $C^2$ but not $C^3$.

## 06 — Trigonometric decomposition

For $0\le x\le1$,

$$
y(x)=\frac12\sin(2\pi Cx)-\frac14\sin(2\pi(C-1)x)-\frac14\sin(2\pi(C+1)x).
$$

This identity is local to the pulse, not a complete spectral representation.

## 07 — Individual mean square

$$
A_b=\frac1{T_b}\int_0^{T_b}\widetilde S_b(t)^2\,dt
=q\int_0^1\sin^4(\pi x)\sin^2(2\pi Cx)\,dx.
$$

$$
\sin^4(\pi x)=\frac{3-4\cos(2\pi x)+\cos(4\pi x)}8,
\quad \sin^2(2\pi Cx)=\frac{1-\cos(4\pi Cx)}2.
$$

By orthogonality, for integer $C\ge2$,

$$
A_b=\frac{3q}{16}=\frac3{64},\qquad
\frac{A_b}{M^2}=\frac3{64M^2}.
$$

## 08 — Minimum common cycle

For the periodic phase vector, a period $P>0$ requires $P/T_b\in\mathbb Z$ for every $b$. Since $2,3\in B$, $P/\tau$ is an integer.

$$
T_c=\min\{P>0:P/T_b\in\mathbb Z\ \forall b\in B\}=\tau\operatorname{lcm}(B).
$$

$$
L=2^5\cdot3^3\cdot5^2\cdot7\cdot11\cdot13\cdot17\cdot19\cdot23\cdot29\cdot31
=144{,}403{,}552{,}893{,}600.
$$

$$
T_c=72{,}201{,}776{,}446{,}800\,\mathrm{s}.
$$

Each point determines its phase modulo one turn; hence the labelled visual state has minimum period $T_c$.

Using a Julian year of 365.25 days (86,400 seconds per day), this is approximately 2.29 million years.

## 09 — Minimum period of the composite signal

Define the third-derivative jump using one-sided limits:

$$
\Delta_b(t)=\widetilde S_b'''(t^+)-\widetilde S_b'''(t^-)
=\begin{cases}
J_b,&t\equiv0\pmod{T_b},\\
-J_b,&t\equiv D_b\pmod{T_b},\\
0,&\text{otherwise}.
\end{cases}
$$

$$
\Delta(t)=\frac1M\sum_{b\in B}\Delta_b(t),\qquad
\Delta_{\max}=\frac1M\sum_{b\in B}J_b.
$$

Since $J_b>0$ and $\Delta_b(t)\le J_b$,

$$
\Delta(t)=\Delta_{\max}
\iff \Delta_b(t)=J_b\ \forall b
\iff t\in T_c\mathbb Z.
$$

One-sided differentiation and subtraction commute with this finite sum. Simultaneous offsets can only decrease the jump below its onset-only maximum. If $P>0$ is a period of $\widetilde S$, then

$$
\Delta(t+P)=\Delta(t)\quad\Longrightarrow\quad
\Delta(P)=\Delta(0)=\Delta_{\max}\quad\Longrightarrow\quad P\in T_c\mathbb Z.
$$

Since $T_c$ is itself a period,

$$
\boxed{T_{\mathrm{audio}}=T_{\mathrm{visual}}=T_c.}
$$

The equality concerns periodic extensions. The composition itself is finite and non-repeating.

## 10 — Superposition

The mean number of rings in their sounding intervals is

$$
\frac1{T_c}\int_0^{T_c}\sum_{b\in B}\mathbf 1_{[0,q)}(\widetilde p_b(t))\,dt=Mq=7.75.
$$

$$
|S(t)|\le\frac1M\sum_{b\in B}|S_b(t)|\le1.
$$

Membership in a sounding interval includes isolated zeros of its carrier or envelope.

## 11 — Zero mean

$$
y(1-x)=-y(x)\quad\Longrightarrow\quad\int_0^1 y(x)\,dx=0.
$$

$$
\int_0^{T_c}S_b(t)\,dt=\frac{T_c}{T_b}D_b\int_0^1y(x)\,dx=0,
\qquad \frac1{T_c}\int_0^{T_c}S(t)\,dt=0.
$$

## 12 — Global mean square

$$
P_{ij}=\tau\operatorname{lcm}(i,j),\qquad
K_{ij}=\frac1{P_{ij}}\int_0^{P_{ij}}\widetilde S_i(t)\widetilde S_j(t)\,dt.
$$

$$
A=\frac1{T_c}\int_0^{T_c}S(t)^2\,dt
=\frac1{M^2}\left(\frac{3M}{64}+2\sum_{i<j}K_{ij}\right).
$$

Each pair integral reduces to overlaps of sounding intervals. In beat coordinates $v=t/\tau$, put $H=\{N,N-4,N+4\}$ with weights $w_N=1/2$ and $w_{N\pm4}=-1/4$. For $a\in i\mathbb Z$, $d\in j\mathbb Z$ let

$$
I=[a,a+qi]\cap[d,d+qj]\cap[0,\operatorname{lcm}(i,j)].
$$

For each nonempty interval $I$ of positive length $\ell$ and midpoint $z$, define

$$
\alpha=2\pi h/i,\quad\beta=2\pi g/j,\quad
U=\alpha(z-a),\quad V=\beta(z-d),\quad\operatorname{sinc}(x)=\begin{cases}\sin x/x,&x\ne0,\\1,&x=0.\end{cases}
$$

$$
F_I(h,g)=\frac\ell2\left[\cos(U-V)\operatorname{sinc}\left(\frac{(\alpha-\beta)\ell}{2}\right)
-\cos(U+V)\operatorname{sinc}\left(\frac{(\alpha+\beta)\ell}{2}\right)\right].
$$

By the product-to-sum identity,

$$
K_{ij}=\frac1{\operatorname{lcm}(i,j)}\sum_I\sum_{h,g\in H}w_hw_gF_I(h,g).
$$

Numerical evaluation of all 465 pairs by analytic endpoint integration at 32 and 60 decimal digits:

$$
\begin{aligned}
\sum_{i<j}K_{ij}&\approx-3.55628263578812\times10^{-8},\\
A&\approx0.00151209670018142277,\\
\sqrt A&\approx0.03888568760072814724,\\
10\log_{10}A&\approx-28.20420434\,\mathrm{dBFS}.
\end{aligned}
$$

The values are numerical evaluations of exact integrals, not sampled audio measurements or a certified error bound.

A second calculation samples the original pulse products at 8,192 midpoints per beat. At fixed fractional beat, the integer residues for each pair range over all combinations congruent modulo their greatest common divisor. This gives RMS 0.03888568760072662.

The independent analytic calculation expands each cosine integral using its sine primitive at the two rational endpoints, reducing turns modulo one before evaluating sine. For zero frequency difference it integrates the constant cosine directly.

## 13 — Final silence

$$
t_b^{\mathrm{off}}=T_c-T_b+D_b=T_c-(1-q)T_b.
$$

$$
\delta=T_c-\max_{b\in B}t_b^{\mathrm{off}}=(1-q)T_{\min}=\tfrac34\,\mathrm{s}.
$$

$$
S(t)=0\qquad(T_c-\delta\le t<T_c).
$$

Immediately before $T_c-\delta$, only the innermost ring remains within its sounding interval and its pulse is not identically zero on any open subinterval. Thus the final silent interval has exactly this length.

The final onset of ring $b$ is $T_c-T_b$. The points keep moving up to the endpoint, where the finite score sets every phase to zero and excludes a new onset.

