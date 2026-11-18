import { Link } from "react-router-dom";
import { Brush, ShieldCheck, GraduationCap, Store, Users } from "lucide-react";
import { Button } from "@/components/ui/button";

const pillars = [
  { icon: Brush, title: "Studio", text: "Draw, layer and animate frame by frame — right on your phone, even offline.", live: true },
  { icon: ShieldCheck, title: "IP Vault", text: "Register your characters and get a certificate proving they're yours." },
  { icon: GraduationCap, title: "Learning Hub", text: "Short lessons on walk cycles, storytelling and the business of art." },
  { icon: Store, title: "Marketplace", text: "Sell your designs and hire voice actors, animators and sound designers." },
  { icon: Users, title: "Collab Space", text: "Post project calls and team up with creators across the continent." },
];

const Index = () => (
  <div className="min-h-screen">
    <div className="kente h-2" />
    <header className="container flex items-center justify-between py-5">
      <span className="font-display text-xl font-extrabold">ToonBox<span className="text-primary">Universe</span></span>
      <Button asChild size="sm"><Link to="/studio">Open Studio</Link></Button>
    </header>

    <section className="container grid items-center gap-10 py-10 md:grid-cols-2 md:py-16">
      <div>
        <p className="mb-3 inline-block rounded-full bg-sun/30 px-3 py-1 text-sm font-semibold">Made for African storytellers</p>
        <h1 className="text-4xl font-extrabold leading-[1.05] sm:text-6xl">From idea to <span className="text-primary">animated</span> story.</h1>
        <p className="mt-5 max-w-md text-lg text-muted-foreground">Create, protect, learn and earn — your whole animation journey in one mobile app.</p>
        <div className="mt-8 flex gap-3">
          <Button asChild size="lg" className="shadow-pop"><Link to="/studio">Start animating</Link></Button>
        </div>
      </div>
      <div className="relative aspect-square max-w-md rounded-[2rem] border-2 border-foreground bg-hero shadow-pop md:ml-auto md:w-full">
        <div className="absolute inset-8 grid grid-cols-3 gap-3">
          {[0, 1, 2].map(i => (
            <div key={i} className="flex items-end justify-center rounded-2xl border-2 border-foreground bg-card" style={{ opacity: 0.45 + i * 0.27 }}>
              <div className="mb-6 h-14 w-10 rounded-t-full bg-foreground" style={{ transform: `translateY(${[-8, 0, -14][i]}px) rotate(${[-8, 0, 8][i]}deg)` }} />
            </div>
          ))}
        </div>
        <span className="absolute -bottom-4 left-6 rounded-full border-2 border-foreground bg-card px-4 py-1 font-display text-sm font-bold">Frame 1 · 2 · 3</span>
      </div>
    </section>

    <section className="container pb-20">
      <h2 className="mb-6 text-2xl font-bold">Everything a creator needs</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {pillars.map(({ icon: I, title, text, live }) => (
          <div key={title} className="rounded-2xl border-2 border-foreground bg-card p-5">
            <I className="mb-3 h-7 w-7 text-primary" />
            <h3 className="font-bold">{title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            <span className={live ? "mt-3 inline-block text-xs font-bold text-accent" : "mt-3 inline-block text-xs font-semibold text-muted-foreground"}>{live ? "Available now" : "Coming soon"}</span>
          </div>
        ))}
      </div>
    </section>
  </div>
);

export default Index;
