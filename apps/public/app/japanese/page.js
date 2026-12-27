import { ItemList, listMetadata } from "../ItemPages";

export const dynamic = "force-dynamic";
export const generateMetadata = ({ searchParams }) => listMetadata("japanese", searchParams);

export default function JapanesePage({ searchParams }) {
  return <ItemList which="japanese" searchParams={searchParams} />;
}
