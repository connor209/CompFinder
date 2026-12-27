import { ItemList, listMetadata } from "../ItemPages";

export const dynamic = "force-dynamic";
export const generateMetadata = ({ searchParams }) => listMetadata("sealed", searchParams);

export default function SealedPage({ searchParams }) {
  return <ItemList which="sealed" searchParams={searchParams} />;
}
