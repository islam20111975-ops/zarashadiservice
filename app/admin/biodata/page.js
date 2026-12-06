"use client";

import {useEffect,useState,useRef} from "react";
import {Suspense} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {GoogleAuthProvider,onAuthStateChanged,signInWithPopup,signInWithRedirect} from "firebase/auth";
import {collection,doc,getDoc,getDocs,onSnapshot,setDoc,serverTimestamp,writeBatch,addDoc} from "firebase/firestore";
import {auth,db} from "../../../lib/firebase";

const ADMINS=["ngogrant454@gmail.com","islam20111975@gmail.com"];
function normalizeGender(value){
  const raw=String(value||"").trim().toLowerCase();
  if(["male","m","man","boy","groom","male rishte","male profile","पुरुष","लड़का","लड़का","ladka","वर"].includes(raw))return "male";
  if(["female","f","woman","girl","bride","female rishte","female profile","महिला","लड़की","लड़की","ladki","वधू"].includes(raw))return "female";
  return "";
}
const empty={id:"",gender:"",name:"",address:"",phone:"",age:"",income:"",description:"",
 maritalStatus:"",height:"",dob:"",birthPlace:"",education:"",occupation:"",company:"",city:"",district:"",state:"",nativePlace:"",
 religion:"",caste:"",language:"",fatherName:"",motherName:"",brothers:"",sisters:"",familyDetails:"",expectations:"",
 preferredAge:"",preferredEducation:"",preferredLocation:"",otherExpectations:"",otherInfo:""};

function imageToDataUrl(file,maxSide=620,maxChars=90000){
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(file),img=new Image();
    img.onload=()=>{
      URL.revokeObjectURL(url);
      const scale=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));
      const w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));
      const c=document.createElement("canvas");c.width=w;c.height=h;
      c.getContext("2d").drawImage(img,0,0,w,h);
      let q=.68,data=c.toDataURL("image/jpeg",q);
      while(data.length>maxChars&&q>.3){q-=.06;data=c.toDataURL("image/jpeg",q)}
      if(data.length>maxChars)reject(new Error("Image bahut badi hai."));
      else resolve(data);
    };
    img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Image read nahi hui."))};
    img.src=url;
  });
}

function dataUrlToSlider(dataUrl,maxSide=320,maxChars=45000){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>{
      const scale=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));
      const w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));
      const c=document.createElement("canvas");c.width=w;c.height=h;
      c.getContext("2d").drawImage(img,0,0,w,h);
      let q=.7,data=c.toDataURL("image/jpeg",q);
      while(data.length>maxChars&&q>.25){q-=.06;data=c.toDataURL("image/jpeg",q)}
      if(data.length>maxChars)reject(new Error("Slider image bahut badi hai."));
      else resolve(data);
    };
    img.onerror=()=>reject(new Error("Slider image read nahi hui."));
    img.src=dataUrl;
  });
}

function BiodataAdminPage(){
  const router=useRouter(),params=useSearchParams();
  const [user,setUser]=useState(undefined),[profiles,setProfiles]=useState([]),[submissions,setSubmissions]=useState([]),[form,setForm]=useState(empty);
  const [files,setFiles]=useState([]),[preview,setPreview]=useState([]),[search,setSearch]=useState("");
  const [saving,setSaving]=useState(false),[syncing,setSyncing]=useState(false),[error,setError]=useState(""),[success,setSuccess]=useState(""),[adminView,setAdminView]=useState(null),[viewLoading,setViewLoading]=useState(false),[activeSection,setActiveSection]=useState("list");
  const [profilesLoaded,setProfilesLoaded]=useState(false),[submissionsLoaded,setSubmissionsLoaded]=useState(false);
  const autoSyncStarted=useRef(false);

  useEffect(()=>onAuthStateChanged(auth,setUser),[]);
  useEffect(()=>{
    if(!ADMINS.includes(user?.email?.toLowerCase()))return;
    setProfilesLoaded(false);setSubmissionsLoaded(false);setProfiles([]);setSubmissions([]);
    const unsubProfiles=onSnapshot(collection(db,"profiles"),s=>{
      setProfiles(s.docs.map(d=>({id:d.id,...d.data()})));
      setProfilesLoaded(true);
    },e=>{setProfilesLoaded(true);setError("Profiles load error: "+e.message)});
    const unsubSubmissions=onSnapshot(collection(db,"profileSubmissions"),s=>{
      setSubmissions(s.docs.map(d=>({id:d.id,...d.data()})));
      setSubmissionsLoaded(true);
    },e=>{setSubmissionsLoaded(true);setError("Profile submissions load error: "+e.message)});
    return()=>{unsubProfiles();unsubSubmissions()};
  },[user]);

  // Free browser-side auto-sync: run once after both admin collections have loaded.
  // Do not run on an empty/failed profiles snapshot, and do not loop on listener updates.
  useEffect(()=>{
    if(!ADMINS.includes(user?.email?.toLowerCase()))return;
    if(!profilesLoaded||!submissionsLoaded||profiles.length===0||autoSyncStarted.current)return;
    autoSyncStarted.current=true;
    syncPublicProfiles();
  },[user,profilesLoaded,submissionsLoaded,profiles.length]);


  useEffect(()=>{
    const edit=params.get("edit");
    if(!edit)return;
    setActiveSection("new");
    if(!profiles.length)return;
    const p=profiles.find(x=>x.id===edit);
    if(!p)return;
    Promise.all([
      getDoc(doc(db,"profileBiodataPrivate",edit)),
      getDoc(doc(db,"profileContact",edit))
    ]).then(([s,cs])=>{
      const d=s.exists()?s.data():{},contact=cs.exists()?cs.data():{};
      setForm({...empty,id:edit,...d,gender:normalizeGender(d.gender)||normalizeGender(p.gender)||"",phone:contact.phone||""});
      setPreview(p.photos||[p.photo].filter(Boolean));
    }).catch(e=>setError("Biodata load nahi hua: "+(e?.message||"Unknown error")));
  },[params,profiles]);

  async function syncPublicProfiles(){
    setError("");setSuccess("");
    if(!ADMINS.includes((auth.currentUser?.email||"").toLowerCase())){
      setError("Sirf Admin account se profile sync ho sakta hai.");return;
    }
    if(syncing||saving)return;
    setSyncing(true);
    let synced=0,skipped=0,failed=0;
    const failures=[];
    try{
      const [profileSnap,submissionSnap]=await Promise.all([
        getDocs(collection(db,"profiles")),
        getDocs(collection(db,"profileSubmissions"))
      ]);
      const approvedByProfile=new Map();
      submissionSnap.docs.forEach(s=>{
        const x=s.data()||{},g=normalizeGender(x.gender),pid=String(x.profileId||"").trim();
        if(x.status==="approved"&&x.visibility==="public"&&x.publicProfile!==false&&pid&&g)approvedByProfile.set(pid,g);
      });
      const eligible=profileSnap.docs;
      const processProfile=async snap=>{
        const p=snap.data()||{},id=snap.id;
        const status=String(p.status||"active").trim().toLowerCase();
        if(status!=="active"||p.visibility==="admin"||p.publicProfile===false){
          skipped++;return;
        }
        let gender=normalizeGender(p.gender||p.sex||p.profileGender||p.category||p.type);
        let privateData={};
        if(!gender){
          try{
            const privateSnap=await getDoc(doc(db,"profileBiodataPrivate",id));
            if(privateSnap.exists()){
              privateData=privateSnap.data()||{};
              gender=normalizeGender(privateData.gender||privateData.sex||privateData.profileGender||privateData.category||privateData.type);
            }
          }catch(e){
            failed++;failures.push(id+": private biodata read - "+(e.message||"error"));return;
          }
        }
        gender=gender||approvedByProfile.get(id)||"";
        if(!gender){skipped++;return;}
        const photo=p.photo||p.image||p.imageUrl||p.photoURL||p.profilePhoto||p.picture||"";
        const photos=Array.isArray(p.photos)&&p.photos.length?p.photos:(photo?[photo]:[]);
        const card={profileId:id,gender,status:"active",updatedAt:serverTimestamp()};
        if(photo)card.photo=photo;
        if(photos.length)card.photos=photos;
        ["verified","createdAt","approvedAt","expiresAt"].forEach(k=>{if(p[k]!==undefined&&p[k]!==null)card[k]=p[k]});
        try{
          // Replace the public mirror with the strict safe-field allowlist.
          // Merge could retain legacy/private keys and make Firestore Rules reject this write.
          await setDoc(doc(db,"publicProfiles",id),card);
          synced++;
        }catch(e){
          failed++;failures.push(id+": publicProfiles write - "+(e.message||"Firestore write error"));
        }
      };
      // Process a small group in parallel to avoid a long one-by-one wait.
      for(let i=0;i<eligible.length;i+=8){
        await Promise.all(eligible.slice(i,i+8).map(processProfile));
      }
      setSuccess("Sync complete: "+synced+" profiles website ke liye publish hue. "+skipped+" skip (gender/visibility/status check), "+failed+" error.");
      if(failures.length)setError("Sync errors: "+failures.slice(0,8).join(" | "));
    }catch(e){
      setError("Sync nahi hua: "+(e.message||"Unknown error")+(e.code?" ["+e.code+"]":""));
    }finally{setSyncing(false);}
  }

  async function login(){
    setError("");
    const p=new GoogleAuthProvider();p.setCustomParameters({prompt:"select_account"});
    try{await signInWithPopup(auth,p)}catch(e){
      if(["auth/popup-blocked","auth/popup-closed-by-user"].includes(e.code)){try{await signInWithRedirect(auth,p)}catch(x){setError(x.message)}}else setError(e.message);
    }
  }

  function chooseFiles(e){
    const fs=Array.from(e.target.files||[]);
    if(fs.length<1||fs.length>5)return setError("1 se 5 photos select karein.");
    if(fs.some(f=>!f.type.startsWith("image/")||f.size>10*1024*1024))return setError("Sirf image aur har file 10 MB se chhoti.");
    setFiles(fs);setPreview(fs.map(f=>URL.createObjectURL(f)));setError("");
  }

  function resetForm(){setForm({...empty});setFiles([]);setPreview([]);setError("");setSuccess("");setActiveSection("new");router.replace("/admin/biodata")}

  async function save(e){
    e?.preventDefault?.();
    if(saving)return;
    setError("");setSuccess("");

    const currentUser=auth.currentUser;
    if(!currentUser){
      setError("❌ Admin login session nahi hai. Pehle Admin login karein.");
      return;
    }
    if(!ADMINS.includes((currentUser.email||"").toLowerCase())){
      setError("❌ Sirf Admin account se Biodata save ho sakta hai.");
      return;
    }

    let id=String(form.id??"").trim();
    if(!id){
      const numericIds=profiles.map(p=>parseInt(String(p.id||""),10)).filter(Number.isFinite);
      id=String(Math.max(0,...numericIds)+1).padStart(3,"0");
    }
    if(!/^[A-Za-z0-9_-]{2,40}$/.test(id)){
      setError("Profile ID galat hai.");
      return;
    }

    const existing=profiles.find(p=>String(p.id)===id);
    const editing=Boolean(params.get("edit"));
    if(existing && !editing){
      setError("❌ Ye Profile ID pehle se maujood hai. Naya biodata ke liye alag Profile ID dein.");
      return;
    }

    const selectedGender=normalizeGender(form.gender);
    if(!selectedGender){setError("Gender zaroor select karein: Male ya Female.");return;}
    const phone=String(form.phone??"").replace(/\D/g,"").slice(0,10);
    // Sabhi biodata fields optional hain. Age/phone ke incomplete values bhi save ko block nahi karenge.
    const ageRaw=String(form.age??"").trim();
    const ageText=/^\d+$/.test(ageRaw) ? ageRaw : "";

    setSaving(true);
    try{
      setSuccess("⏳ Saving...");

      let photos=[];
      if(files.length){
        photos=await Promise.all(files.map(f=>imageToDataUrl(f)));
      }else{
        photos=existing?.photos||[existing?.photo].filter(Boolean);
      }

      const profileData={
        profileId:id,
        gender:selectedGender,
        photos,
        photo:photos[0]||"",
        status:existing?.status==="deleted"?"deleted":"active",
        updatedAt:serverTimestamp()
      };

      const biodataData={
        profileId:id,
        gender:String(form.gender||""),
        name:String(form.name??"").trim(),
        address:String(form.address??"").trim(),
        age:ageText?Number(ageText):"",
        income:String(form.income??"").trim(),
        maritalStatus:String(form.maritalStatus??"").trim(),
        height:String(form.height??"").trim(),
        dob:String(form.dob??"").trim(),
        birthPlace:String(form.birthPlace??"").trim(),
        education:String(form.education??"").trim(),
        occupation:String(form.occupation??"").trim(),
        company:String(form.company??"").trim(),
        city:String(form.city??"").trim(),
        district:String(form.district??"").trim(),
        state:String(form.state??"").trim(),
        nativePlace:String(form.nativePlace??"").trim(),
        religion:String(form.religion??"").trim(),
        caste:String(form.caste??"").trim(),
        language:String(form.language??"").trim(),
        fatherName:String(form.fatherName??"").trim(),
        motherName:String(form.motherName??"").trim(),
        brothers:String(form.brothers??"").trim(),
        sisters:String(form.sisters??"").trim(),
        familyDetails:String(form.familyDetails??"").trim(),
        description:String(form.description??"").trim(),
        expectations:String(form.expectations??"").trim(),
        preferredAge:String(form.preferredAge??"").trim(),
        preferredEducation:String(form.preferredEducation??"").trim(),
        preferredLocation:String(form.preferredLocation??"").trim(),
        otherExpectations:String(form.otherExpectations??"").trim(),
        otherInfo:String(form.otherInfo??"").trim(),
        updatedAt:serverTimestamp()
      };

      const batch=writeBatch(db);
      batch.set(doc(db,"profiles",id),profileData,{merge:true});
      // Keep the public card mirror in sync; it contains no private biodata or phone.
      batch.set(doc(db,"publicProfiles",id),{
        profileId:id,
        gender:profileData.gender,
        photos:profileData.photos,
        photo:profileData.photo,
        status:profileData.status,
        updatedAt:serverTimestamp()
      },{merge:true});
      batch.set(doc(db,"profileBiodataPrivate",id),biodataData,{merge:true});
      batch.set(doc(db,"profileContact",id),{
        profileId:id,
        phone,
        updatedAt:serverTimestamp()
      },{merge:true});

      await batch.commit();

      if(!existing){
        try{
          const userSnap=await getDocs(collection(db,"users"));
          const recipients=userSnap.docs.map(customer=>customer.id).filter(uid=>uid&&uid!==currentUser.uid);
          const title="नया रिश्ता आया है";
          const message="Zara Nikah Service par naya profile "+id+" add hua hai. Male/Female Rishte dekhein.";
          for(let i=0;i<recipients.length;i+=400){
            const notificationBatch=writeBatch(db);
            recipients.slice(i,i+400).forEach(uid=>{
              notificationBatch.set(doc(collection(db,"notifications")),{
                uid,title,message,type:"new_profile",profileId:id,read:false,createdAt:serverTimestamp()
              });
            });
            await notificationBatch.commit();
          }
          if(recipients.length){
            const idToken=await currentUser.getIdToken();
            const pushResponse=await fetch("/api/push/send",{
              method:"POST",
              headers:{"Content-Type":"application/json","Authorization":"Bearer "+idToken},
              body:JSON.stringify({uids:recipients,title,message})
            });
            const pushData=await pushResponse.json().catch(()=>({}));
            if(!pushResponse.ok)throw new Error(pushData.error||("Push HTTP "+pushResponse.status));
            console.info("New biodata notifications:",{inApp:recipients.length,pushSent:pushData.sent||0,pushFailed:pushData.failureCount||0});
          }
        }catch(notificationError){console.warn("New profile notification failed:",notificationError)}
      }

      // Photo slider optional hai; main biodata save ko kabhi block nahi karega.
      if(photos[0]){
        try{
          const sliderImage=await dataUrlToSlider(photos[0]);
          await setDoc(doc(db,"homeSliderImages",id),{
            profileId:id,image:sliderImage,status:"active",updatedAt:serverTimestamp()
          },{merge:true});
          const sliderRef=doc(db,"settings","homeSlider");
          const sliderSettings=await getDoc(sliderRef);
          const currentSliderIds=sliderSettings.exists()&&Array.isArray(sliderSettings.data().profileIds)
            ?sliderSettings.data().profileIds.map(String):[];
          await setDoc(sliderRef,{
            profileIds:[...new Set([...currentSliderIds,id])],
            updatedAt:serverTimestamp()
          },{merge:true});
        }catch(sliderError){
          console.warn("Optional slider update failed:",sliderError);
        }
      }

      setError("");
      setSuccess((existing?"✅ SUCCESS — Biodata update ho gaya • Profile ID: ":"✅ SUCCESS — Naya Biodata save ho gaya • Profile ID: ")+id);
      setActiveSection("list");
      router.replace("/admin/biodata");
      setTimeout(()=>setSuccess(""),5000);
    }catch(e){
      console.error("Biodata save error:",e);
      setSuccess("");
      setError("❌ Save nahi hua: "+(e?.message||"Unknown error")+(e?.code?" ["+e.code+"]":""));
    }finally{
      setSaving(false);
    }
  }

  const fieldLabels={
    name:"Full Name",address:"Full Address",age:"Age",income:"Income",maritalStatus:"Marital Status",height:"Height",
    dob:"Date of Birth",birthPlace:"Birth Place",education:"Education",occupation:"Occupation / Business",
    company:"Company / Institution",city:"City",district:"District",state:"State",nativePlace:"Native Place / Hometown",
    religion:"Religion / Maslak",caste:"Biradari / Community",language:"Language / Mother Tongue",
    fatherName:"Father Name",motherName:"Mother Name",brothers:"Brothers",sisters:"Sisters",familyDetails:"Family Details",
    description:"About / Biodata Description",expectations:"Marriage / Partner Expectations",preferredAge:"Preferred Age",
    preferredEducation:"Preferred Education",preferredLocation:"Preferred Location",otherExpectations:"Other Expectations",
    otherInfo:"Other Important Information"
  };

  async function viewAdmin(p){
    setViewLoading(true);setError("");
    try{
      const [s,cs]=await Promise.all([
        getDoc(doc(db,"profileBiodataPrivate",p.id)),
        getDoc(doc(db,"profileContact",p.id))
      ]);
      setAdminView({id:p.id,profile:p,biodata:s.exists()?s.data():{},contact:cs.exists()?cs.data():{}});
    }catch(e){setError("Biodata view nahi hua: "+e.message)}
    finally{setViewLoading(false)}
  }

  async function edit(p){
    const [s,cs]=await Promise.all([getDoc(doc(db,"profileBiodataPrivate",p.id)),getDoc(doc(db,"profileContact",p.id))]);
    const d=s.exists()?s.data():{},contact=cs.exists()?cs.data():{};
    setForm({...empty,id:p.id,...d,gender:normalizeGender(d.gender)||normalizeGender(p.gender)||"",phone:contact.phone||""});
    setPreview(p.photos||[p.photo].filter(Boolean));setFiles([]);setActiveSection("new");router.replace("/admin/biodata?edit="+encodeURIComponent(p.id));window.scrollTo({top:0,behavior:"smooth"});
  }

  async function remove(p){
    if(p.status==="deleted")return;
    if(!confirm("Is biodata ko hide karein? Paid payment/access history delete nahi hogi."))return;
    try{
      const batch=writeBatch(db);
      batch.set(doc(db,"profiles",p.id),{status:"deleted",updatedAt:serverTimestamp()},{merge:true});
      batch.set(doc(db,"publicProfiles",p.id),{profileId:p.id,status:"deleted",updatedAt:serverTimestamp()},{merge:true});
      await batch.commit();
      alert("Biodata hide ho gaya.");
    }catch(e){setError(e.message)}
  }

  async function permanentlyDelete(p){
    if(!confirm("⚠️ Profile "+p.id+" ko PERMANENTLY DELETE karein? Biodata, photo aur mobile record delete ho jayega. Payment/access history delete nahi hogi."))return;

    setError("");
    setSuccess("");

    try{
      // Sab profile records ek hi atomic batch mein delete honge.
      // Isse ek record delete aur doosra record bacha rehne ki problem nahi hogi.
      const batch=writeBatch(db);

      batch.delete(doc(db,"profiles",p.id));
      batch.delete(doc(db,"publicProfiles",p.id));
      batch.delete(doc(db,"profileBiodataPrivate",p.id));
      batch.delete(doc(db,"profileContact",p.id));
      batch.delete(doc(db,"homeSliderImages",p.id));

      // Home slider ke profileIds se bhi ID hatao.
      const sliderRef=doc(db,"settings","homeSlider");
      const sliderSnap=await getDoc(sliderRef);
      if(sliderSnap.exists()){
        const currentIds=Array.isArray(sliderSnap.data().profileIds)
          ? sliderSnap.data().profileIds.map(String)
          : [];
        const nextIds=currentIds.filter(x=>x!==String(p.id));
        batch.set(sliderRef,{
          profileIds:nextIds,
          updatedAt:serverTimestamp()
        },{merge:true});
      }

      await batch.commit();

      // Delete ke baad public profile record verify karo.
      const deletedProfile=await getDoc(doc(db,"profiles",p.id));
      if(deletedProfile.exists()){
        throw new Error("Profile Firestore se delete verify nahi hua.");
      }

      if(params.get("edit")===p.id)resetForm();
      if(adminView?.id===p.id)setAdminView(null);

      setSuccess("✅ SUCCESS — Profile "+p.id+" permanently delete ho gaya.");
      setTimeout(()=>setSuccess(""),5000);
    }catch(e){
      setError("❌ Profile "+p.id+" delete nahi hua: "+(e?.message||"Unknown error"));
    }
  }

  const filtered=profiles.filter(p=>(p.id+" "+p.gender+" "+(p.name||"")).toLowerCase().includes(search.toLowerCase())).sort((a,b)=>a.id.localeCompare(b.id));
  if(user===undefined)return <main><section className="admin cardPage"><h1>Loading...</h1></section></main>;
  if(!user)return <main><section className="admin cardPage"><div className="adminIcon">🔐</div><h1>Admin Login</h1><p>Google se Admin login karein.</p><button className="primaryAction" onClick={login}>Google Login →</button>{error&&<div className="errorBox">{error}</div>}{success&&<div className="successBox" style={{marginBottom:14,fontWeight:800}}>🎉 {success}</div>}</section></main>;
  if(!ADMINS.includes(user.email?.toLowerCase()))return <main><section className="admin cardPage"><div className="adminIcon">🚫</div><h1>Access Denied</h1><button className="backAction" onClick={()=>auth.signOut()}>Logout</button></section></main>;

  return <main><section className="admin dashboardPage">
    <div className="dashTop"><div><span className="eyebrow">ZARA NIKAH SERVICE</span><h1>📋 Biodata Management</h1><p>Har person ka biodata, photo aur description alag record rahega.</p></div><button className="logout" onClick={()=>router.push("/admin")}>← Admin Board</button></div>
    {error&&<div className="errorBox">{error}</div>}
    {success&&<div role="status" aria-live="assertive" style={{position:"fixed",left:"50%",top:"50%",transform:"translate(-50%,-50%)",zIndex:2147483647,width:"min(92vw,560px)",padding:"20px 22px",borderRadius:20,border:"3px solid #168653",background:"#eafff3",color:"#075c35",textAlign:"center",fontWeight:900,fontSize:18,boxShadow:"0 20px 70px rgba(0,0,0,.35)"}}>{success}</div>}
    <button type="button" className="primaryAction" style={{width:"100%",margin:"12px 0",minHeight:50}} onClick={syncPublicProfiles} disabled={saving||syncing}>{syncing?"⏳ Profiles sync ho rahe hain...":"🔄 Sync All Active Profiles to Website"}</button>
    <div className="cardButtons" style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:12,margin:"18px 0"}}>
      <button type="button" onClick={()=>{setActiveSection("new");setError("");setSuccess("");}} aria-pressed={activeSection==="new"} style={{minHeight:54,fontWeight:900,border:activeSection==="new"?"2px solid #b58a35":"1px solid #ddd",background:activeSection==="new"?"#eaf6ef":"#fff",color:"#145b3c",borderRadius:14}}>➕ New Biodata</button>
      <button type="button" onClick={()=>{setActiveSection("list");setError("");setSuccess("");router.replace("/admin/biodata");}} aria-pressed={activeSection==="list"} style={{minHeight:54,fontWeight:900,border:activeSection==="list"?"2px solid #b58a35":"1px solid #ddd",background:activeSection==="list"?"#eaf6ef":"#fff",color:"#145b3c",borderRadius:14}}>📋 All Biodata ({profilesLoaded?profiles.length:"..."})</button>
    </div>
    {activeSection==="new"&&<form className="adminBox biodataForm" onSubmit={save}>
      <div className="boxTitle"><div><span className="eyebrow">SEPARATE BIODATA</span><h3>{form.id?"✏️ Edit Biodata":"➕ New Biodata"}</h3></div>{form.id&&<button type="button" className="backAction" style={{width:"auto",marginTop:0}} onClick={resetForm}>+ New</button>}</div>
      <div className="formGrid">
        <input className="adminInput" placeholder="Profile ID (unique)" value={form.id} disabled={!!params.get("edit")} onChange={e=>setForm({...form,id:e.target.value})}/>
        <select className="adminInput" required value={normalizeGender(form.gender)} onChange={e=>setForm({...form,gender:e.target.value})}><option value="">Gender select karein *</option><option value="female">Female</option><option value="male">Male</option></select>
      </div>
      <input className="adminInput" placeholder="Full Name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/>
      <textarea className="adminInput" rows="3" placeholder="Full Address" value={form.address} onChange={e=>setForm({...form,address:e.target.value})}/>
      <div className="formGrid">
        <input className="adminInput" placeholder="Mobile" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value.replace(/\D/g,"").slice(0,10)})}/>
        <input className="adminInput" type="text" inputMode="numeric" pattern="[0-9]*" placeholder="Age (optional)" value={form.age ?? ""} onChange={e=>setForm({...form,age:e.target.value.replace(/\D/g,"").slice(0,3)})}/>
      </div>
      <input className="adminInput" placeholder="Income" value={form.income} onChange={e=>setForm({...form,income:e.target.value})}/>
      <div className="formGrid">
        <input className="adminInput" placeholder="Marital Status" value={form.maritalStatus} onChange={e=>setForm({...form,maritalStatus:e.target.value})}/>
        <input className="adminInput" placeholder="Height" value={form.height} onChange={e=>setForm({...form,height:e.target.value})}/>
      </div>
      <div className="formGrid">
        <input className="adminInput" placeholder="Date of Birth" value={form.dob} onChange={e=>setForm({...form,dob:e.target.value})}/>
        <input className="adminInput" placeholder="Birth Place" value={form.birthPlace} onChange={e=>setForm({...form,birthPlace:e.target.value})}/>
      </div>
      <div className="formGrid">
        <input className="adminInput" placeholder="Education" value={form.education} onChange={e=>setForm({...form,education:e.target.value})}/>
        <input className="adminInput" placeholder="Occupation / Business" value={form.occupation} onChange={e=>setForm({...form,occupation:e.target.value})}/>
      </div>
      <input className="adminInput" placeholder="Company / Institution" value={form.company} onChange={e=>setForm({...form,company:e.target.value})}/>
      <div className="formGrid">
        <input className="adminInput" placeholder="City" value={form.city} onChange={e=>setForm({...form,city:e.target.value})}/>
        <input className="adminInput" placeholder="District" value={form.district} onChange={e=>setForm({...form,district:e.target.value})}/>
      </div>
      <div className="formGrid">
        <input className="adminInput" placeholder="State" value={form.state} onChange={e=>setForm({...form,state:e.target.value})}/>
        <input className="adminInput" placeholder="Native Place / Hometown" value={form.nativePlace} onChange={e=>setForm({...form,nativePlace:e.target.value})}/>
      </div>
      <div className="formGrid">
        <input className="adminInput" placeholder="Religion / Maslak" value={form.religion} onChange={e=>setForm({...form,religion:e.target.value})}/>
        <input className="adminInput" placeholder="Biradari / Community" value={form.caste} onChange={e=>setForm({...form,caste:e.target.value})}/>
      </div>
      <input className="adminInput" placeholder="Language / Mother Tongue" value={form.language} onChange={e=>setForm({...form,language:e.target.value})}/>
      <div className="formGrid">
        <input className="adminInput" placeholder="Father Name" value={form.fatherName} onChange={e=>setForm({...form,fatherName:e.target.value})}/>
        <input className="adminInput" placeholder="Mother Name" value={form.motherName} onChange={e=>setForm({...form,motherName:e.target.value})}/>
      </div>
      <div className="formGrid">
        <input className="adminInput" placeholder="Brothers" value={form.brothers} onChange={e=>setForm({...form,brothers:e.target.value})}/>
        <input className="adminInput" placeholder="Sisters" value={form.sisters} onChange={e=>setForm({...form,sisters:e.target.value})}/>
      </div>
      <textarea className="adminInput" rows="3" placeholder="Family Details" value={form.familyDetails} onChange={e=>setForm({...form,familyDetails:e.target.value})}/>
      <textarea className="adminInput descriptionBox" rows="5" placeholder="About / Biodata Description" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/>
      <textarea className="adminInput" rows="4" placeholder="Marriage / Partner Expectations" value={form.expectations} onChange={e=>setForm({...form,expectations:e.target.value})}/>
      <div className="formGrid">
        <input className="adminInput" placeholder="Preferred Age" value={form.preferredAge} onChange={e=>setForm({...form,preferredAge:e.target.value})}/>
        <input className="adminInput" placeholder="Preferred Education" value={form.preferredEducation} onChange={e=>setForm({...form,preferredEducation:e.target.value})}/>
      </div>
      <input className="adminInput" placeholder="Preferred Location" value={form.preferredLocation} onChange={e=>setForm({...form,preferredLocation:e.target.value})}/>
      <textarea className="adminInput" rows="3" placeholder="Other Expectations" value={form.otherExpectations} onChange={e=>setForm({...form,otherExpectations:e.target.value})}/>
      <textarea className="adminInput" rows="3" placeholder="Other Important Information" value={form.otherInfo} onChange={e=>setForm({...form,otherInfo:e.target.value})}/>
      <label className="uploadBox">📷 Photos (optional, maximum 5)<input type="file" accept="image/*" multiple onChange={chooseFiles}/><small>Photos compress hokar Firestore mein save hongi.</small></label>
      {preview.length>0&&<div className="photoPreviewGrid">{preview.map((s,i)=><img key={i} src={s} alt={"Preview "+(i+1)}/>)}</div>}
      <div className="messageBox">{saving?"⏳ Biodata save ho raha hai...":form.id?"✏️ Changes save karne ke liye neeche <b>Save Biodata</b> dabayein.":"📝 Biodata bhar kar neeche <b>Save Biodata</b> dabayein. Save hone ke baad neeche <b>All Biodata</b> mein profile dikhegi."}</div><div style={{position:"relative"}}><button type="button" onClick={save} className="primaryAction" style={{width:"100%",marginTop:12,whiteSpace:"nowrap",minHeight:52}} disabled={saving}>{saving?"⏳ Saving...":"💾 Save Biodata"}</button>{success&&<div role="status" aria-live="assertive" style={{marginTop:12,padding:"14px 16px",borderRadius:16,border:"2px solid #168653",background:"#eafff3",color:"#075c35",textAlign:"center",fontWeight:900,fontSize:16,boxShadow:"0 8px 25px rgba(0,0,0,.12)"}}>{success}</div>}</div>
    </form>}

    {activeSection==="list"&&<div className="adminList">
      <div className="listHead"><div><h3>📋 All Biodata</h3><small>Har card ek alag Profile ID hai.</small></div><span>{filtered.length}</span></div>
      <input className="adminInput" placeholder="🔎 Profile ID / Name / Gender search..." value={search} onChange={e=>setSearch(e.target.value)}/>
      {!profilesLoaded?<div className="empty">⏳ Firestore se Biodata load ho raha hai...</div>:filtered.length===0?<div className="empty">Firestore profiles collection mein koi record nahi mila. Agar pehle 80 records the, upar Profiles load error dekhein aur Firebase project/login verify karein.</div>:filtered.map(p=>{
        const photos=p.photos?.length?p.photos:[p.photo].filter(Boolean);
        return <div className="userAdminCard" key={p.id}>
          <div className="rowProfile">{photos[0]?<img src={photos[0]} alt=""/>:<div className="rowPlaceholder">📷</div>}<div><b>{p.id}</b>{normalizeGender(p.gender)?<small>{normalizeGender(p.gender)==="female"?"Female":"Male"}</small>:<small style={{color:"#b42318",fontWeight:800}}>⚠️ Gender missing — Edit karein</small>}<small>{p.status==="deleted"?"⚠️ Hidden":"✓ Active"}</small></div></div>
          <div className="cardButtons"><button onClick={()=>edit(p)}>✏️ Edit</button>{p.status==="deleted"?<button onClick={async()=>{try{const batch=writeBatch(db);batch.set(doc(db,"profiles",p.id),{status:"active",updatedAt:serverTimestamp()},{merge:true});batch.set(doc(db,"publicProfiles",p.id),{profileId:p.id,gender:p.gender||"",photos:p.photos||[],photo:p.photo||"",status:"active",updatedAt:serverTimestamp()},{merge:true});await batch.commit();alert("Biodata restore ho gaya.");}catch(e){setError(e.message)}}}>↩️ Restore</button>:<button onClick={()=>remove(p)}>🗑 Hide</button>}<button onClick={()=>viewAdmin(p)}>👁 View</button><button onClick={()=>permanentlyDelete(p)} style={{color:"#b42318",borderColor:"#f3b5b0"}}>❌ Delete</button></div>
        </div>
      })}
    </div>}

    {adminView&&<div onClick={()=>setAdminView(null)} style={{position:"fixed",inset:0,zIndex:1000,background:"rgba(20,12,35,.68)",padding:"18px",overflowY:"auto"}}>
      <div onClick={e=>e.stopPropagation()} style={{maxWidth:760,margin:"20px auto",background:"#fff",borderRadius:24,padding:22,boxShadow:"0 25px 80px rgba(0,0,0,.3)",textAlign:"left"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,borderBottom:"1px solid #eee",paddingBottom:14}}>
          <div><span className="eyebrow">ADMIN VIEW</span><h2 style={{margin:"5px 0"}}>📋 Complete Biodata — {adminView.id}</h2></div>
          <button className="backAction" style={{width:"auto",margin:0}} onClick={()=>setAdminView(null)}>✕ Close</button>
        </div>
        <div style={{marginTop:16,display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10}}>
          {(adminView.profile.photos||[adminView.profile.photo].filter(Boolean)).map((src,i)=><img key={i} src={src} alt="" style={{width:"100%",height:190,objectFit:"cover",borderRadius:16}}/>)}
        </div>
        <div style={{marginTop:18}}>
          <h3>📱 Contact</h3>
          {(adminView.contact.phone||adminView.biodata.phone)&&<div className="adminBox" style={{margin:0,padding:15}}>Mobile: <b>{adminView.contact.phone||adminView.biodata.phone}</b></div>}
          <h3 style={{marginTop:22}}>📋 Biodata Details</h3>
          <div style={{display:"grid",gap:9}}>
            {Object.entries({...adminView.biodata,gender:adminView.biodata.gender||adminView.profile.gender})
              .filter(([k,v])=>!["profileId","updatedAt","phone"].includes(k)&&v!==""&&v!==null&&v!==undefined)
              .map(([k,v])=><div key={k} style={{padding:"11px 13px",background:"#faf9fc",border:"1px solid #eee",borderRadius:12}}>
                <small style={{display:"block",color:"#76687e",fontWeight:800}}>{fieldLabels[k]||"Gender"}</small>
                <b style={{display:"block",marginTop:3,whiteSpace:"pre-wrap"}}>{k==="gender"?(v==="female"?"Female":"Male"):String(v)}</b>
              </div>)}
          </div>
        </div>
      </div>
    </div>}

    {viewLoading&&<div className="messageBox">Loading complete biodata...</div>}
  </section></main>;
}


export default function BiodataAdmin(){
  return <Suspense fallback={<main><section className="admin cardPage"><h1>Loading...</h1></section></main>}><BiodataAdminPage/></Suspense>;
}
