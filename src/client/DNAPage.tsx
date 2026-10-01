import { useState } from "react";
import { DNAPage as DnaIdentityPage } from "./DnaIdentityPage";
import { ReferencesPage } from "./ReferencesPage";
import { ResultsPage } from "./ResultsPage";
import { DnaVersionsPage } from "./DnaVersionsPage";
import { ProductionPage } from "./ProductionPage";
import "./intelligence.css";

type Tab="dna"|"references"|"results"|"versions"|"production";

export function DNAPage(){
  const[tab,setTab]=useState<Tab>("dna");
  return <div className="intelligenceHub">
    <nav className="intelligenceTabs" aria-label="Criação inteligente e produção">
      <button className={tab==="dna"?"active":""} type="button" onClick={()=>setTab("dna")}>DNA Maju</button>
      <button className={tab==="references"?"active":""} type="button" onClick={()=>setTab("references")}>Referências</button>
      <button className={tab==="results"?"active":""} type="button" onClick={()=>setTab("results")}>Resultados</button>
      <button className={tab==="versions"?"active":""} type="button" onClick={()=>setTab("versions")}>Versões</button>
      <button className={tab==="production"?"active":""} type="button" onClick={()=>setTab("production")}>Produção</button>
    </nav>
    {tab==="dna"&&<DnaIdentityPage/>}
    {tab==="references"&&<ReferencesPage/>}
    {tab==="results"&&<ResultsPage/>}
    {tab==="versions"&&<DnaVersionsPage/>}
    {tab==="production"&&<ProductionPage/>}
  </div>;
}
