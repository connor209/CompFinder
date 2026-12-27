import Collection from "./Collection";
export const metadata = { title: "Your Pokémon card collection", description: "Track what your Pokémon cards are worth in pounds, what you paid, and how the value has moved. No account needed.", alternates: { canonical: "/collection" } };
export default function Page() { return <Collection />; }
