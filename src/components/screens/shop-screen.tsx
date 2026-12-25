"use client";
import { RARITY } from "@/game/data/core";
import { SHOP, type ShopOffer } from "@/game/data/economy";
import { useGame } from "@/game/store";
import { useServerNow } from "../shell";
import { Button, Dot, Icon, Panel, Price, Title, cx } from "../ui/kit";

const SECTIONS: readonly { key: ShopOffer["category"]; title: string; text: string; icon: string }[] = [
  { key: "quotidien", title: "Offres du jour", text: "Renouvelées chaque nuit", icon: "clock" },
  { key: "provisions", title: "Provisions", text: "De quoi nourrir tout le troupeau", icon: "carrot" },
  { key: "equipement", title: "Sellerie", text: "Coffres d'équipement", icon: "saddle" },
  { key: "comptoir", title: "Comptoir des jetons", text: "Échangez vos trophées de combat", icon: "token" },
];
const PURSE_ICON = { coins: "coin", gems: "gem", tokens: "token" } as const;

function Offer({ o }: { o: ShopOffer }) {
  const p = useGame((s) => s.player)!;
  const claim = useGame((s) => s.claim);
  const bought = p.daily.bought[o.key] ?? 0;
  const soldOut = o.limit > 0 && bought >= o.limit;
  const have = o.price ? p[o.price.currency] : 0;
  return (
    <article className={cx("frame relative flex flex-col items-center gap-1 text-center", `frame-${o.rarity}`, soldOut && "opacity-60")}>
      <Icon name={o.icon} size={72} className={o.price ? undefined : "a-bob"} />
      <h4 className="pixel outlined-sm text-lg font-bold leading-tight" style={{ color: RARITY[o.rarity].light }}>{o.name}</h4>
      <p className="flex-1 text-sm leading-snug text-[#e8e0ff]">{o.text}</p>
      {o.limit > 0 && <span className="text-xs text-mist">{o.limit - bought} / {o.limit} aujourd&apos;hui</span>}
      <Button tone={o.price ? "green" : "gold"} className="mt-1 w-full" disabled={soldOut || (o.price !== null && have < o.price.amount)} onClick={() => void claim("buy", { offer: o.key }, o.name)}>
        {soldOut ? "Revient demain" : o.price ? <Price icon={PURSE_ICON[o.price.currency]} amount={o.price.amount} have={have} /> : "Gratuit"}
      </Button>
      {!o.price && !soldOut && <Dot className="-right-1 -top-1" />}
    </article>
  );
}

export function ShopScreen() {
  const now = useServerNow();
  const left = 86_400_000 - (now % 86_400_000);
  const hours = Math.floor(left / 3_600_000);
  const minutes = Math.floor((left % 3_600_000) / 60_000);
  return (
    <div className="h-full p-2 sm:p-4">
      <Panel className="mx-auto flex h-full max-w-6xl flex-col">
        <Title icon="shop" className="mb-3" right={<span className="flex items-center gap-1 text-sm text-mist tall:hidden"><Icon name="clock" size={24} />Nouvelles offres dans {hours} h {String(minutes).padStart(2, "0")}</span>}>Boutique</Title>
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {SECTIONS.map((s) => (
            <section key={s.key} className="mb-5">
              <h3 className="mb-2 flex items-center gap-2">
                <Icon name={s.icon} size={24} />
                <span className="pixel text-xl font-bold text-gold">{s.title}</span>
                <span className="text-sm text-mist">{s.text}</span>
              </h3>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                {SHOP.filter((o) => o.category === s.key).map((o) => <Offer key={o.key} o={o} />)}
              </div>
            </section>
          ))}
          <p className="pb-2 text-center text-xs text-mist">Toutes les monnaies se gagnent en jouant. Horse Legends ne contient aucun achat réel.</p>
        </div>
      </Panel>
    </div>
  );
}
