import Wishlist from "./Wishlist";
export const metadata = { title: "Your wishlist", description: "Keep an eye on the Pokémon cards you want and set the price you'd pay. No account needed.", alternates: { canonical: "/wishlist" } };
export default function Page() { return <Wishlist />; }
