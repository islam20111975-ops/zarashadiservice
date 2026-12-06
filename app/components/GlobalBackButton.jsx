"use client";

import {usePathname,useRouter} from "next/navigation";

export default function GlobalBackButton(){
  const pathname=usePathname();
  const router=useRouter();

  if(!pathname || pathname==="/") return null;

  function goBack(){
    if(typeof window!=="undefined" && window.history.length>1){
      router.back();
    }else{
      router.push("/");
    }
  }

  return (
    <button
      type="button"
      className="globalBackButton"
      onClick={goBack}
      aria-label="Pichhle page par jayein"
      title="Back"
    >
      <span aria-hidden="true">←</span>
      <span>Back</span>
    </button>
  );
}
