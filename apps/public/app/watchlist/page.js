import Watchlist from "./Watchlist";
export const metadata = { title: "Your watchlist", description: "Keep an eye on the Pokémon cards you want and set the price you'd pay. No account needed.", alternates: { canonical: "/watchlist" } };
export default function Page() { return <Watchlist />; }
