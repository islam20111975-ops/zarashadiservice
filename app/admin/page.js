"use client";

import {useEffect,useState,useRef} from "react";
import {useRouter} from "next/navigation";
import {GoogleAuthProvider,signInWithPopup,signInWithRedirect,onAuthStateChanged,signOut} from "firebase/auth";
import {collection,doc,getDoc,getDocs,onSnapshot,setDoc,serverTimestamp,updateDoc,runTransaction,addDoc,deleteDoc,writeBatch,arrayUnion,deleteField} from "firebase/firestore";
import {auth,db} from "../../lib/firebase";

const ADMINS=["ngogrant454@gmail.com","islam20111975@gmail.com"];

function sanitizeAdminPostHtml(input){
  let value=String(input||"").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"");
  // Older posts were saved as Markdown/plain text. Convert common formatting safely.
  if(!/<[a-z][^>]*>/i.test(value)){
    value=value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    value=value.replace(/\\?\*\*(.+?)\\?\*\*/g,"<strong>$1</strong>");
    value=value.replace(/\\?\*(.+?)\\?\*/g,"<em>$1</em>");
    value=value.replace(/^### (.+)$/gm,"<strong>$1</strong>").replace(/^## (.+)$/gm,"<strong>$1</strong>").replace(/^# (.+)$/gm,"<strong>$1</strong>");
    value=value.replace(/^[-•] (.+)$/gm,"• $1").replace(/\n/g,"<br>");
  }
  value=value.replace(/<font\b([^>]*)>/gi,function(tag,attrs){
    const color=(attrs.match(/color=["']?(#[0-9a-fA-F]{3,8})["']?/i)||[])[1];
    const size=(attrs.match(/size=["']?([1-7])["']?/i)||[])[1];
    const px={1:10,2:13,3:16,4:19,5:24,6:32,7:48};
    const style=(color?"color:"+color+";":"")+(size?"font-size:"+px[size]+"px;":"");
    return "<span"+(style?' style="'+style+'"':"")+">";
  }).replace(/<\/font>/gi,"</span>");
  value=value.replace(/<(?!\/?(?:b|strong|i|em|u|br|p|div|span)\b)[^>]*>/gi,"");
  value=value.replace(/<(b|strong|i|em|u|br|p|div|span)\b([^>]*)>/gi,function(tag,name,attrs){
    const safeName=name.toLowerCase();
    if(safeName==="br")return "<br>";
    if(safeName!=="span")return "<"+safeName+">";
    const color=(attrs.match(/color\s*:\s*(#[0-9a-fA-F]{3,8})/i)||[])[1];
    const size=(attrs.match(/font-size\s*:\s*(\d{1,2}px)/i)||[])[1];
    const safeStyle=(color?"color:"+color+";":"")+(size&&parseInt(size,10)>=8&&parseInt(size,10)<=64?"font-size:"+size+";":"");
    return "<span"+(safeStyle?' style="'+safeStyle+'"':"")+">";
  });
  return value;
}

export default function Admin(){
  const router=useRouter();
  const adminContentRef=useRef(null);
  const [showScrollTop,setShowScrollTop]=useState(false);
  const [user,setUser]=useState(undefined),[tab,setTab]=useState("dashboard"),[error,setError]=useState("");
  const [profiles,setProfiles]=useState([]),[users,setUsers]=useState([]),[authUsers,setAuthUsers]=useState([]),[authUsersLoading,setAuthUsersLoading]=useState(false),[authUsersError,setAuthUsersError]=useState(""),[presence,setPresence]=useState([]);
  const [chats,setChats]=useState([]),[selectedChatId,setSelectedChatId]=useState(""),[chatMessages,setChatMessages]=useState([]),[chatReply,setChatReply]=useState(""),[chatSending,setChatSending]=useState(false);
  const [posts,setPosts]=useState([]),[postText,setPostText]=useState(""),[editingPostId,setEditingPostId]=useState(""),[postBackgroundColor,setPostBackgroundColor]=useState("#fff7ed"),[postTextColor,setPostTextColor]=useState("#3b1d0b"),[postImageCleared,setPostImageCleared]=useState(false);
  const [tickerText,setTickerText]=useState(""),[tickerSaving,setTickerSaving]=useState(false);
  const [broadcastText,setBroadcastText]=useState(""),[broadcastSending,setBroadcastSending]=useState(false),[notificationDeleting,setNotificationDeleting]=useState(false),[pushLogs,setPushLogs]=useState([]),[pushLogsLoading,setPushLogsLoading]=useState(false),[pushLogsError,setPushLogsError]=useState(""),[pushLogsDeleting,setPushLogsDeleting]=useState(false),[recipientUids,setRecipientUids]=useState([]);
  const [faqs,setFaqs]=useState([]),[faqQuestion,setFaqQuestion]=useState(""),[faqAnswer,setFaqAnswer]=useState(""),[editingFaqId,setEditingFaqId]=useState("");
  const [postImageFile,setPostImageFile]=useState(null),[postImagePreview,setPostImagePreview]=useState("");
  const postEditorRef=useRef(null),postSelectionRef=useRef(null);
  const [recharges,setRecharges]=useState([]),[requests,setRequests]=useState([]),[transactions,setTransactions]=useState([]),[profileSubmissions,setProfileSubmissions]=useState([]);
  const [social,setSocial]=useState({whatsapp:"",facebook:"",instagram:""}),[upi,setUpi]=useState(""),[qrFile,setQrFile]=useState(null),[qrPreview,setQrPreview]=useState("");
  const [wallFile,setWallFile]=useState(null),[wallPreview,setWallPreview]=useState("");
  const [logoFile,setLogoFile]=useState(null),[logoPreview,setLogoPreview]=useState("");
  const [appLogoFile,setAppLogoFile]=useState(null),[appLogoPreview,setAppLogoPreview]=useState("");
  const [splashFile,setSplashFile]=useState(null),[splashPreview,setSplashPreview]=useState("");
  const sliderSyncDone=useRef(false);
  const [saving,setSaving]=useState(false),[requestFilter,setRequestFilter]=useState("all"),[requestSearch,setRequestSearch]=useState(""),[processingAccessId,setProcessingAccessId]=useState("");
  const [pages,setPages]=useState({about:"Zara Nikah Service ek online Nikah aur rishta profile service hai. Hamara maqsad serious rishta search karne wale users ko registered profiles ek simple aur organised platform par available karana hai.\n\nWebsite par profiles ko manage kiya jata hai aur users ko available service ke rules ke mutabik profile information ka access diya jata hai.\n\nZara Nikah Service ka focus simple process, privacy aur Nikah ke liye serious rishta search par hai.\n\nKisi bhi service, profile ya registration se related sawal ke liye Contact page par diye gaye madhyam se message karein.",contact:"Zara Nikah Service se contact karne ke liye website par diye gaye WhatsApp/social contact option ka use karein.\n\nMessage mein apna naam aur apni query ya zaroori details likhein, taaki aapki request ko samajhna aur jawab dena aasaan ho.\n\nProfile, registration, payment, biodata access ya mobile-number access se related sawal bhi message ke zariye bheje ja sakte hain.\n\nPlease bina zaroorat personal ya sensitive information share na karein.",privacy:"Zara Nikah Service users ki information ko service provide karne aur account/profile management ke liye use karta hai.\n\nGoogle login se milne wali basic account information aur user dwara submit ki gayi profile information ko service ke purpose ke liye process kiya ja sakta hai.\n\nPrivate biodata, contact/mobile number aur payment-related information ko public profile par bina authorised access ke display nahi kiya jata.\n\nPayment ke waqt diya gaya UTR/Transaction ID payment verification aur request processing ke liye use kiya ja sakta hai.\n\nUsers ko apni personal information sirf utni hi submit karni chahiye jitni service ke liye zaroori ho. Kisi privacy concern ke liye Contact page ke madhyam se message karein.",terms:"Zara Nikah Service par users registered rishta profiles dekhne aur website par available services ka use kar sakte hain.\n\nRegistration, profile information, payment aur access request ke waqt sahi information dena user ki responsibility hai.\n\nBiodata ya mobile-number access paid service ke roop mein available ho sakta hai. Payment request verification aur approval ke baad access diya jata hai.\n\nWebsite par kisi profile ki personal information ka misuse, unauthorised copying, sharing ya harassment ke liye use nahi kiya jana chahiye.\n\nZara Nikah Service par dikhayi gayi profile information ko users ko respect aur privacy ke saath use karna chahiye.\n\nService ke rules, fees aur available features ko zaroorat ke mutabik update kiya ja sakta hai. Website ka use karte rehne ka matlab updated terms ko follow karna hai."});

  useEffect(()=>{
    const onScroll=()=>setShowScrollTop(window.scrollY>320);
    onScroll();
    window.addEventListener("scroll",onScroll,{passive:true});
    return()=>window.removeEventListener("scroll",onScroll);
  },[]);
  useEffect(()=>{
    if(!ADMINS.includes(user?.email?.toLowerCase()))return;
    adminContentRef.current?.scrollIntoView({behavior:"smooth",block:"start"});
  },[tab,user]);
  useEffect(()=>onAuthStateChanged(auth,setUser),[]);
  useEffect(()=>{
    if(!ADMINS.includes(user?.email?.toLowerCase()))return;
    let cancelled=false;
    (async()=>{
      setAuthUsersLoading(true);setAuthUsersError("");
      try{
        const idToken=await user.getIdToken();
        const response=await fetch("/api/admin/auth-users",{cache:"no-store",headers:{Authorization:"Bearer "+idToken}});
        const data=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(data.error||("HTTP "+response.status));
        if(!cancelled)setAuthUsers(Array.isArray(data.users)?data.users:[]);
      }catch(e){if(!cancelled)setAuthUsersError(e.message||"Google Login accounts load nahi hue.");}
      finally{if(!cancelled)setAuthUsersLoading(false);}
    })();
    return()=>{cancelled=true;};
  },[user]);
  useEffect(()=>{
    if(!ADMINS.includes(user?.email?.toLowerCase())||!selectedChatId){setChatMessages([]);return;}
    return onSnapshot(collection(db,"supportChats",selectedChatId,"messages"),s=>{
      const rows=s.docs.map(d=>({id:d.id,...d.data()}));rows.sort((a,b)=>(a.createdAt?.toMillis?.()||0)-(b.createdAt?.toMillis?.()||0));setChatMessages(rows);
    },e=>setError("Chat messages load error: "+e.message));
  },[user,selectedChatId]);

  async function syncSliderImages(rows){
    if(sliderSyncDone.current)return;
    sliderSyncDone.current=true;
    try{
      for(const p of rows.filter(x=>x.status!=="deleted"&&((Array.isArray(x.photos)&&x.photos[0])||x.photo))){
        const ref=doc(db,"homeSliderImages",p.id);
        const existing=await getDoc(ref);
        if(existing.exists()&&existing.data().image)continue;
        const source=(Array.isArray(p.photos)&&p.photos[0])||p.photo;
        const img=new Image();img.src=source;
        await new Promise((res,rej)=>{img.onload=res;img.onerror=rej});
        const scale=Math.min(1,320/Math.max(img.naturalWidth,img.naturalHeight));
        const canvas=document.createElement("canvas");
        canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
        canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
        canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
        let q=.7,data=canvas.toDataURL("image/jpeg",q);
        while(data.length>45000&&q>.25){q-=.06;data=canvas.toDataURL("image/jpeg",q)}
        if(data.length<=45000)await setDoc(ref,{profileId:p.id,image:data,status:"active",updatedAt:serverTimestamp()},{merge:true});
      }
    }catch(e){setError("Slider image sync error: "+e.message)}
  }

  useEffect(()=>{
    if(!ADMINS.includes(user?.email?.toLowerCase()))return;
    const unsubs=[];
    const watch=(path,setter,ordered=false)=>{
      const q=collection(db,path);
      unsubs.push(onSnapshot(q,s=>{const rows=s.docs.map(d=>({id:d.id,...d.data()})); if(ordered) rows.sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0)); setter(rows)},e=>setError(path+" load error: "+e.message)));
    };
    watch("homePosts",setPosts,true);watch("faqItems",setFaqs,true);unsubs.push(onSnapshot(doc(db,"settings","homeTicker"),snap=>setTickerText(snap.exists()?(snap.data().text||""):""),e=>setError("Ticker load error: "+e.message)));watch("profiles",rows=>{
      // Rebuild safe public cards from legacy profiles. If the legacy card has
      // no gender, recover it only from the matching private biodata document;
      // never guess a person's gender from their name/photo.
      const privateKeys=["name","age","height","city","state","language","religion","community","education","occupation","company","maritalStatus","about","address","income","dob","birthPlace","district","nativePlace","caste","fatherName","motherName","brothers","sisters","familyDetails","expectations","preferredAge","preferredEducation","preferredLocation","otherExpectations","otherInfo","description","phone","email","uid","ownerUid","ownerEmail"];
      rows.forEach(p=>{
        (async()=>{
          // Sirf active aur public legacy profiles ko card collection mein sync karein.
          // Admin-only, pending aur deleted records public nahi hone chahiye.
          if((p.status&&p.status!=="active")||p.visibility==="admin"||p.publicProfile===false)return;
          const maleValues=["male","m","man","boy","groom","male rishte","male profile","पुरुष","लड़का","लड़का","ladka","वर"];
          const femaleValues=["female","f","woman","girl","bride","female rishte","female profile","महिला","लड़की","लड़की","ladki","वधू"];
          const normalizeGender=value=>{
            const raw=String(value||"").trim().toLowerCase();
            return maleValues.includes(raw)?"male":femaleValues.includes(raw)?"female":"";
          };
          let gender=normalizeGender(p.gender||p.sex||p.profileGender||p.category||p.type);
          if(!gender){
            const privateSnap=await getDoc(doc(db,"profileBiodataPrivate",p.id));
            if(privateSnap.exists()){
              const privateData=privateSnap.data()||{};
              gender=normalizeGender(privateData.gender||privateData.sex||privateData.profileGender||privateData.category||privateData.type);
            }
          }
          const publicPhoto=p.photo||p.image||p.imageUrl||p.photoURL||p.profilePhoto||p.picture||"";
          const publicPhotos=Array.isArray(p.photos)&&p.photos.length?p.photos:(publicPhoto?[publicPhoto]:[]);
          const publicCard={profileId:p.id,status:p.status||"active",updatedAt:serverTimestamp()};
          if(["male","female"].includes(gender))publicCard.gender=gender;
          if(publicPhoto)publicCard.photo=publicPhoto;
          if(publicPhotos.length)publicCard.photos=publicPhotos;
          ["verified","createdAt","approvedAt","expiresAt"].forEach(key=>{
            if(p[key]!==undefined&&p[key]!==null)publicCard[key]=p[key];
          });
          // Merge only non-empty safe fields; do not erase an existing valid
          // gender/photo when an older legacy record is incomplete.
          await setDoc(doc(db,"publicProfiles",p.id),publicCard,{merge:true});
          if(!privateKeys.some(key=>Object.prototype.hasOwnProperty.call(p,key)))return;
          const biodata={profileId:p.id};
          privateKeys.filter(key=>!["phone","email","uid","ownerUid","ownerEmail"].includes(key)).forEach(key=>{
            if(!Object.prototype.hasOwnProperty.call(p,key)||p[key]===undefined||p[key]===null)return;
            if(typeof p[key]==="string"&&!p[key].trim())return;
            biodata[key]=p[key];
          });
          if(!biodata.gender&&["male","female"].includes(gender))biodata.gender=gender;
          if(Object.prototype.hasOwnProperty.call(biodata,"community")){biodata.caste=biodata.community;delete biodata.community;}
          if(Object.prototype.hasOwnProperty.call(biodata,"about")){biodata.description=biodata.about;delete biodata.about;}
          const batch=writeBatch(db);
          batch.set(doc(db,"profileBiodataPrivate",p.id),{...biodata,migratedAt:serverTimestamp()},{merge:true});
          if(p.phone)batch.set(doc(db,"profileContact",p.id),{profileId:p.id,phone:String(p.phone).replace(/\D/g,""),migratedAt:serverTimestamp()},{merge:true});
          const remove={};privateKeys.forEach(key=>{if(Object.prototype.hasOwnProperty.call(p,key))remove[key]=deleteField();});
          batch.update(doc(db,"profiles",p.id),remove);
          await batch.commit();
        })().catch(e=>console.warn("Legacy profile sync failed:",p.id,e));
      });
      setProfiles(rows);
      syncSliderImages(rows);
      const profileIds=rows.filter(p=>p.status!=="deleted"&&((Array.isArray(p.photos)&&p.photos[0])||p.photo)).sort((x,y)=>x.id.localeCompare(y.id)).map(p=>p.id);
      setDoc(doc(db,"settings","homeSlider"),{profileIds,updatedAt:serverTimestamp()},{merge:true}).catch(()=>{});
    });watch("users",setUsers);
    watch("walletRechargeRequests",setRecharges,true);watch("paidAccessRequests",setRequests,true);watch("profileSubmissions",rows=>{
      setProfileSubmissions(rows);
      rows.forEach(x=>{
        const v=String(x.utr||"");
        if(/^[0-9]{12}$/.test(v))setDoc(doc(db,"profileSubmissionUtrClaims",v),{utr:v,createdAt:x.createdAt||serverTimestamp()},{merge:true}).catch(()=>{});
        // Restore public card metadata from an approved submission if an older /profiles
        // document was incomplete and its gender/photo was lost during migration.
        const gender=String(x.gender||"").trim().toLowerCase();
        const profileId=String(x.profileId||"").trim();
        if(x.status==="approved"&&x.visibility==="public"&&x.publicProfile!==false&&profileId&&["male","female"].includes(gender)){
          const card={profileId,gender,status:"active",verified:true,updatedAt:serverTimestamp()};
          if(x.photo){card.photo=x.photo;card.photos=[x.photo];}
          if(x.expiresAt)card.expiresAt=x.expiresAt;
          setDoc(doc(db,"publicProfiles",profileId),card,{merge:true}).catch(e=>console.warn("Approved submission card restore failed:",profileId,e));
        }
      });
    },true);watch("walletTransactions",setTransactions,true);watch("userPresence",setPresence);watch("supportChats",rows=>{rows.sort((a,b)=>(b.updatedAt?.toMillis?.()||0)-(a.updatedAt?.toMillis?.()||0));setChats(rows);setSelectedChatId(old=>old&&rows.some(x=>x.id===old)?old:(rows[0]?.id||""));});
    getDoc(doc(db,"settings","social")).then(s=>s.exists()&&setSocial({...{whatsapp:"",facebook:"",instagram:""},...s.data()})).catch(()=>{});
    getDoc(doc(db,"settings","payment")).then(s=>{if(s.exists()){setUpi(s.data().upiId||"");setQrPreview(s.data().qrUrl||"")}}).catch(e=>setError("Payment settings load error: "+e.message));
    getDoc(doc(db,"settings","appearance")).then(s=>{if(s.exists())setWallPreview(s.data().wallpaper||"")}).catch(e=>setError("Appearance settings load error: "+e.message));
    getDoc(doc(db,"settings","branding")).then(s=>{if(s.exists()){setLogoPreview(s.data().logo||"");setAppLogoPreview(s.data().appIcon||"");setSplashPreview(s.data().splash||"")}}).catch(e=>setError("Branding settings load error: "+e.message));
    getDoc(doc(db,"settings","legalPages")).then(s=>{if(s.exists())setPages(p=>({...p,about:s.data().about||"",contact:s.data().contact||"",privacy:s.data().privacy||"",terms:s.data().terms||""}))}).catch(e=>setError("Website pages load error: "+e.message));
    return()=>unsubs.forEach(x=>x());
  },[user]);

  async function loadPushLogs(){
    if(!user)return;
    setPushLogsLoading(true);setPushLogsError("");
    try{
      const idToken=await user.getIdToken();
      const response=await fetch("/api/push/send",{cache:"no-store",headers:{Authorization:"Bearer "+idToken}});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||("HTTP "+response.status));
      setPushLogs(Array.isArray(data.logs)?data.logs:[]);
      setRecipientUids(Array.isArray(data.recipientUids)?data.recipientUids:[]);
    }catch(e){setPushLogsError(e.message||"Push logs load nahi hue.");}
    finally{setPushLogsLoading(false);}
  }

  async function deletePushLogs(){
    if(!user||!window.confirm("Kya aap sabhi purane Push Logs delete karna chahte hain? Isse sirf logs delete honge; users, profiles, payments aur notifications safe rahenge."))return;
    setPushLogsDeleting(true);setPushLogsError("");
    try{
      const idToken=await user.getIdToken();
      const response=await fetch("/api/push/send",{method:"DELETE",cache:"no-store",headers:{Authorization:"Bearer "+idToken}});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||("HTTP "+response.status));
      setPushLogs([]);
      setPushLogsError("✅ "+(data.deleted||0)+" purane Push Logs delete ho gaye.");
    }catch(e){setPushLogsError(e.message||"Push Logs delete nahi hue.");}
    finally{setPushLogsDeleting(false);}
  }

  useEffect(()=>{if(tab==="notifications"&&ADMINS.includes(user?.email?.toLowerCase()))loadPushLogs();},[tab,user]);

  async function sendPushToUsers(uids,title,message){
    const unique=[...new Set((uids||[]).filter(Boolean))];
    if(!unique.length)return {ok:false,sent:0,failureCount:0,error:"Kisi user ka UID nahi mila."};
    if(!user)return {ok:false,sent:0,failureCount:unique.length,error:"Admin login session nahi mila."};
    try{
      const idToken=await user.getIdToken();
      const response=await fetch("/api/push/send",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+idToken},body:JSON.stringify({uids:unique,title,message})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok){
        const reason=data.error||("HTTP "+response.status);
        return {ok:false,sent:Number(data.sent||0),failureCount:Number(data.failureCount??unique.length),error:reason};
      }
      return {ok:Number(data.failureCount||0)===0&&Number(data.sent||0)>0,sent:Number(data.sent||0),failureCount:Number(data.failureCount||0),registeredDevices:Number(data.registeredDevices||0),errors:Array.isArray(data.errors)?data.errors:[]};
    }catch(e){
      return {ok:false,sent:0,failureCount:unique.length,error:e.message||"Network error"};
    }
  }
  async function sendBroadcastNotification(e){
    e.preventDefault();
    const message=broadcastText.trim();
    if(!message||broadcastSending)return;
    if(message.length>3000){setError("Message 3000 characters se chhota rakhein.");return;}
    setBroadcastSending(true);setError("");
    try{
      const idToken=await user.getIdToken();
      const recipientsResponse=await fetch("/api/push/send",{headers:{Authorization:"Bearer "+idToken}});
      const recipientsData=await recipientsResponse.json().catch(()=>({}));
      if(!recipientsResponse.ok)throw new Error(recipientsData.error||"Registered users load nahi hue.");
      const targetUids=[...new Set(Array.isArray(recipientsData.recipientUids)?recipientsData.recipientUids:[])];
      setRecipientUids(targetUids);
      if(!targetUids.length)throw new Error("Firebase users collection mein registered users ki UID nahi mili. All Users tab mein user records check karein.");
      let saved=0,saveFailures=0;
      for(let i=0;i<targetUids.length;i+=400){
        const batch=targetUids.slice(i,i+400);
        const results=await Promise.allSettled(batch.map(uid=>addDoc(collection(db,"notifications"),{uid,title:"📢 Zara Nikah Service",message,type:"admin_broadcast",read:false,createdAt:serverTimestamp()})));
        results.forEach(r=>r.status==="fulfilled"?saved++:saveFailures++);
      }
      const push=saved?await sendPushToUsers(targetUids,"📢 Zara Nikah Service",message):{ok:false,sent:0,failureCount:targetUids.length,error:"Notification save nahi hui."};
      setBroadcastText("");
      const sendSuccessful=saved===targetUids.length&&saveFailures===0&&push.ok;
      const statusText=(sendSuccessful?"✅ SEND SUCCESSFUL":"❌ SEND FAILED")+" — In-app: "+saved+"/"+targetUids.length+" users; mobile push accepted: "+push.sent+" devices; push failed: "+(push.failureCount||0)+(saveFailures?", in-app save failed: "+saveFailures:"")+(push.error?" • "+push.error:"");
      setError(statusText);
    }catch(err){setError("Notification nahi bheji ja saki: "+err.message)}
    finally{setBroadcastSending(false)}
  }
  async function notifyCustomer(uid,title,message,type="service"){
    if(!uid)return {saved:false,push:{ok:false,sent:0,failureCount:0,error:"User UID missing"}};
    try{
      await addDoc(collection(db,"notifications"),{uid,title,message,type,read:false,createdAt:serverTimestamp()});
      const push=await sendPushToUsers([uid],title,message);
      return {saved:true,push};
    }catch(e){
      return {saved:false,push:{ok:false,sent:0,failureCount:1,error:e.message||"Notification save failed"}};
    }
  }
  async function notifyNewProfile(profileId,ownerUid){
    const message="Zara Nikah Service par naya profile "+profileId+" add hua hai. Website par Male/Female Rishte dekhein.";
    const recipientUids=[...new Set(authUsers.map(x=>x.uid).filter(uid=>uid&&uid!==ownerUid))];
    const savedUids=[];
    let saveFailures=0;
    for(let i=0;i<recipientUids.length;i+=400){
      const batch=recipientUids.slice(i,i+400);
      const results=await Promise.allSettled(batch.map(uid=>addDoc(collection(db,"notifications"),{
        uid,title:"नया रिश्ता आया है",message,type:"new_profile",profileId,read:false,createdAt:serverTimestamp()
      })));
      results.forEach((result,index)=>{
        if(result.status==="fulfilled")savedUids.push(batch[index]);
        else saveFailures++;
      });
    }
    const push=savedUids.length
      ?await sendPushToUsers(savedUids,"नया रिश्ता आया है",message)
      :{ok:false,sent:0,failureCount:0,error:"Kisi recipient ki in-app notification save nahi hui."};
    return {recipientCount:recipientUids.length,savedCount:savedUids.length,saveFailures,push};
  }
  async function sendAdminReply(e){
    e.preventDefault();const message=chatReply.trim();if(!message||!selectedChatId||chatSending)return;
    setChatSending(true);setError("");
    try{
      const x=chats.find(v=>v.id===selectedChatId);if(!x)throw new Error("Customer chat nahi mili.");
      await addDoc(collection(db,"supportChats",selectedChatId,"messages"),{text:message,senderUid:user.uid,senderEmail:user.email||"",senderRole:"admin",createdAt:serverTimestamp()});
      await updateDoc(doc(db,"supportChats",selectedChatId),{lastMessage:message,lastSender:"admin",updatedAt:serverTimestamp(),unreadForAdmin:false,unreadForUser:true});
      await notifyCustomer(selectedChatId,"एडमिन का जवाब",message.slice(0,180),"chat_reply");
      setChatReply("");
    }catch(e){setError("Reply send nahi hua: "+e.message)}
    finally{setChatSending(false)}
  }
  async function setUserAccessStatus(x,status){
    try{
      if(!x?.id||!["approved","pending","rejected"].includes(status))return;
      await updateDoc(doc(db,"users",x.id),{status,accessReviewedAt:serverTimestamp(),accessReviewedBy:user.email});
      setError((x.email||x.id)+" access status: "+status);
    }catch(e){setError("User access status update nahi hua: "+e.message)}
  }

  async function saveFaq(e){
    e.preventDefault();const question=faqQuestion.trim(),answer=faqAnswer.trim();
    if(!question||!answer){setError("FAQ ka sawal aur jawab dono likhein.");return}
    if(question.length>300||answer.length>2000){setError("Sawal 300 aur jawab 2000 characters tak rakhein.");return}
    setSaving(true);setError("");
    try{const data={question,answer,updatedAt:serverTimestamp(),updatedBy:user.email};if(editingFaqId)await updateDoc(doc(db,"faqItems",editingFaqId),data);else await addDoc(collection(db,"faqItems"),{...data,createdAt:serverTimestamp()});setFaqQuestion("");setFaqAnswer("");setEditingFaqId("");setError(editingFaqId?"FAQ update ho gaya.":"Naya FAQ add ho gaya.");}
    catch(e){setError("FAQ save nahi hua: "+e.message)}finally{setSaving(false)}
  }
  function editFaq(item){setEditingFaqId(item.id);setFaqQuestion(item.question||"");setFaqAnswer(item.answer||"");window.scrollTo({top:0,behavior:"smooth"});}
  async function removeFaq(item){if(!confirm("Is FAQ ko delete karein?"))return;try{await deleteDoc(doc(db,"faqItems",item.id));if(editingFaqId===item.id){setEditingFaqId("");setFaqQuestion("");setFaqAnswer("")}setError("FAQ delete kar diya gaya.")}catch(e){setError("FAQ delete nahi hua: "+e.message)}}

  async function publishPost(e){
    e.preventDefault();
    const plainText=(postEditorRef.current?.innerText||postText).trim();
    const text=(postEditorRef.current?.innerHTML||"").trim()&&plainText?postEditorRef.current.innerHTML:postText.trim();
    if(!plainText&&!postImageFile){setError("Post ka text ya image zaroor add karein.");return}
    if(plainText.length>5000){setError("Post 5000 characters se chhoti rakhein.");return}
    setSaving(true);setError("");
    try{
      let image=editingPostId&&!postImageCleared?(posts.find(p=>p.id===editingPostId)?.image||""):"";
      if(postImageFile){
        if(!postImageFile.type.startsWith("image/"))throw new Error("Sirf image file upload karein.");
        const source=URL.createObjectURL(postImageFile);
        try{
          const img=new Image();img.src=source;
          await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject});
          const scale=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));
          const canvas=document.createElement("canvas");
          canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
          canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
          canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
          let quality=.78;image=canvas.toDataURL("image/jpeg",quality);
          while(image.length>350000&&quality>.3){quality-=.08;image=canvas.toDataURL("image/jpeg",quality)}
          if(image.length>350000)throw new Error("Image bahut badi hai. Chhoti image select karein.");
        }finally{URL.revokeObjectURL(source)}
      }
      if(editingPostId){await updateDoc(doc(db,"homePosts",editingPostId),{text,image,backgroundColor:postBackgroundColor,textColor:postTextColor,updatedBy:user.email,updatedAt:serverTimestamp()});setError("Post update ho gayi.");setEditingPostId("");setPostText("");if(postEditorRef.current)postEditorRef.current.innerHTML="";postSelectionRef.current=null;setPostImageFile(null);setPostImagePreview("");setPostImageCleared(false);setSaving(false);return;}
      await addDoc(collection(db,"homePosts"),{text,image,backgroundColor:postBackgroundColor,textColor:postTextColor,createdBy:user.email,createdAt:serverTimestamp(),status:"active"});
      // Notify every registered user about the new admin post.
      const recipientUids=[...new Set(users.map(x=>x.uid||x.id).filter(uid=>uid&&uid!==user.uid))];
      const notificationTitle="📢 Zara Nikah Service par nayi post";
      const notificationMessage=plainText?plainText.slice(0,180):"Zara Nikah Service par admin ne nayi photo post ki hai. App kholkar dekhein.";
      for(let i=0;i<recipientUids.length;i+=400){
        const batch=recipientUids.slice(i,i+400);
        await Promise.all(batch.map(uid=>addDoc(collection(db,"notifications"),{
          uid,title:notificationTitle,message:notificationMessage,type:"admin_post",read:false,createdAt:serverTimestamp()
        })));
      }
      const pushResult=recipientUids.length
        ?await sendPushToUsers(recipientUids,notificationTitle,notificationMessage)
        :{ok:false,sent:0,failureCount:0,error:"Koi registered user UID nahi mila."};
      setPostText("");if(postEditorRef.current)postEditorRef.current.innerHTML="";postSelectionRef.current=null;setPostImageFile(null);setPostImagePreview("");
      if(pushResult.ok){
        setError("Post publish ho gayi. In-app notification "+recipientUids.length+" users ko save hui. Mobile push: "+pushResult.sent+" devices par bheji gayi.");
      }else{
        const reason=pushResult.error||((pushResult.failureCount||0)+" devices par push fail hua.");
        setError("Post publish ho gayi, lekin mobile push poori tarah successful nahi hui. In-app notification "+recipientUids.length+" users ko save hui. Mobile push sent: "+pushResult.sent+", failed: "+pushResult.failureCount+". Reason: "+reason);
      }
    }catch(e){setError("Post publish nahi hui: "+e.message)}
    finally{setSaving(false)}
  }
  function rememberPostSelection(){const selection=window.getSelection();if(selection&&selection.rangeCount)postSelectionRef.current=selection.getRangeAt(0).cloneRange();}
  function applyPostFormatting(command,value){const editor=postEditorRef.current;if(!editor)return;editor.focus();const selection=window.getSelection();if(postSelectionRef.current){selection.removeAllRanges();selection.addRange(postSelectionRef.current)}document.execCommand(command,false,value);rememberPostSelection();setPostText(editor.innerText||"");}
  function editPost(post){setEditingPostId(post.id);setPostText(post.text||"");setPostBackgroundColor(post.backgroundColor||"#fff7ed");setPostTextColor(post.textColor||"#3b1d0b");setPostImageFile(null);setPostImagePreview(post.image||"");setPostImageCleared(false);setTimeout(()=>{if(postEditorRef.current)postEditorRef.current.innerHTML=post.text||"";},0);window.scrollTo({top:0,behavior:"smooth"});}
  function cancelEditPost(){setEditingPostId("");setPostText("");if(postEditorRef.current)postEditorRef.current.innerHTML="";postSelectionRef.current=null;setPostImageFile(null);setPostImagePreview("");setPostImageCleared(false);setPostBackgroundColor("#fff7ed");setPostTextColor("#3b1d0b");}
  async function removePost(post){
    if(!confirm("Is post ko website se delete karein?"))return;
    try{await deleteDoc(doc(db,"homePosts",post.id));setError("Post delete kar di gayi.")}
    catch(e){setError("Post delete nahi hui: "+e.message)}
  }

  async function login(){
    setError("");const p=new GoogleAuthProvider();p.setCustomParameters({prompt:"select_account"});
    try{await signInWithPopup(auth,p)}catch(e){if(["auth/popup-blocked","auth/popup-closed-by-user"].includes(e.code)){try{await signInWithRedirect(auth,p)}catch(x){setError(x.message)}}else setError(e.message)}
  }
  const logout=()=>signOut(auth);

  async function approveRecharge(x){
    try{
      if(x.status!=="pending")return;
      const amount=Number(x.amount);
      if(![100,500,1000].includes(amount))throw new Error("Recharge amount valid nahi hai.");
      if(x.paymentMethod!=="upi"&&x.paymentMethod!=="qr")throw new Error("Recharge payment method valid nahi hai.");
      if(!x.utr)throw new Error("Recharge UTR missing hai.");
      const reqRef=doc(db,"walletRechargeRequests",x.id);
      const userRef=doc(db,"users",x.uid);
      const txRef=doc(db,"walletTransactions",x.id+"_recharge");

      await runTransaction(db,async t=>{
        const reqSnap=await t.get(reqRef);
        if(!reqSnap.exists())throw new Error("Recharge request nahi mili.");
        const req=reqSnap.data();
        if(req.status!=="pending")throw new Error("Ye recharge already process ho chuka hai.");
        if(req.uid!==x.uid)throw new Error("Recharge request user mismatch hai.");
        if(Number(req.amount)!==amount)throw new Error("Recharge request amount mismatch hai.");
        if(String(req.utr||"")!==String(x.utr||""))throw new Error("Recharge request UTR mismatch hai.");
        if(!["upi","qr"].includes(req.paymentMethod))throw new Error("Recharge payment method invalid hai.");
        if(!req.utr || !req.utrClaimId)throw new Error("Recharge UTR claim missing hai.");
        const claimRef=doc(db,"paymentUtrClaims",req.utrClaimId);
        const claimSnap=await t.get(claimRef);
        if(!claimSnap.exists())throw new Error("UTR claim nahi mila.");
        const claim=claimSnap.data();
        if(claim.uid!==req.uid || claim.kind!=="recharge" || Number(claim.amount)!==amount || claim.requestId!==x.id || claim.utr!==req.utr)throw new Error("Recharge UTR claim mismatch hai.");

        const userSnap=await t.get(userRef);
        const oldBalance=Number(userSnap.exists()?userSnap.data().walletBalance||0:0);
        const newBalance=oldBalance+amount;

        t.update(reqRef,{
          status:"approved",
          approvedAt:serverTimestamp(),
          approvedAmount:amount
        });
        if(reqSnap.data().lockId)t.delete(doc(db,"pendingPaymentLocks",reqSnap.data().lockId));
        t.set(txRef,{
          uid:x.uid,
          type:"recharge",
          direction:"credit",
          amount,
          signedAmount:amount,
          balanceAfter:newBalance,
          utr:x.utr||"",
          requestId:x.id,
          status:"approved",
          createdAt:serverTimestamp()
        },{merge:true});
        t.set(userRef,{
          walletBalance:newBalance,
          lastRecharge:amount
        },{merge:true});
      });
      const notice=await notifyCustomer(x.uid,"पेमेंट अप्रूव हो गया","₹"+amount+" Wallet Recharge approve ho gaya hai. Aapka wallet update kar diya gaya hai.","payment_approved");
      const push=notice.push||{};
      setError("✓ ₹"+amount+" Wallet recharge approve ho gaya. User in-app notification: "+(notice.saved?"saved":"failed")+" • Mobile push sent: "+(push.sent||0)+", failed: "+(push.failureCount||0)+(push.error?" • "+push.error:""));
    }catch(e){setError("Recharge approve nahi hua: "+e.message)}
  }
  async function rejectRecharge(x){if(!confirm("Recharge reject karein?"))return;try{await runTransaction(db,async t=>{const ref=doc(db,"walletRechargeRequests",x.id);const s=await t.get(ref);if(!s.exists()||s.data().status!=="pending")throw new Error("Request already process ho chuki hai.");t.update(ref,{status:"rejected",rejectedAt:serverTimestamp()});if(s.data().lockId)t.delete(doc(db,"pendingPaymentLocks",s.data().lockId));});}catch(e){setError("Recharge reject nahi hua: "+e.message)}}

  function openProfileApprovalWhatsApp(x){
    const raw=String(x?.phone||"").trim();
    let phone=raw.replace(/\D/g,"");
    if(phone.startsWith("0")&&phone.length===11)phone=phone.slice(1);
    if(phone.length===10)phone="91"+phone;
    if(!/^91[6-9][0-9]{9}$/.test(phone)){
      setError("Is User ka mobile number sahi nahi hai. Profile mein 10 digit mobile number check karein.");
      return;
    }
    const profileLine=x.visibility==="admin"?"Aapka profile Admin-only mode mein approve ho gaya hai.":"Aapka profile "+(x.profileId||"")+" public website par approve ho gaya hai.";
    const message="Assalamu Alaikum "+(x.name||"")+" ji,\n\nAapka Zara Nikah Service profile approve ho gaya hai.\n"+profileLine+"\nAapki ₹299 registration / 3 months service request approve kar di gayi hai.\n\nShukriya,\nZara Nikah Service";
    const url="https://wa.me/"+phone+"?text="+encodeURIComponent(message);
    window.open(url,"_blank","noopener,noreferrer");
  }

  async function approveProfileSubmission(x){
    if(x.status!=="pending")return;
    setProcessingAccessId(x.id);
    try{
      if(!x.utr||Number(x.amount)!==299)throw new Error("₹299 payment UTR missing hai.");
      const subRef=doc(db,"profileSubmissions",x.id);
      const subSnap=await getDoc(subRef);
      if(!subSnap.exists()||subSnap.data().status!=="pending")throw new Error("Request already process ho chuki hai.");
      const now=Date.now();
      if(x.visibility==="admin"){
        await updateDoc(subRef,{status:"approved",paymentStatus:"received",visibility:"admin",approvedAt:serverTimestamp(),expiresAt:new Date(now+90*24*60*60*1000),approvedBy:user.email,publicProfile:false,activityHistory:arrayUnion({action:"approved",by:user.email||"Admin",at:new Date()})});
        const ownerNotice=await notifyCustomer(x.uid,"आपका रिश्ता अप्रूव हो गया","Aapka profile Admin-only mode mein approve ho gaya hai.","profile_approved");
        const push=ownerNotice.push||{};
        setError("✓ Profile Admin-only approve ho gayi. Owner in-app: "+(ownerNotice.saved?"saved":"failed")+" • Mobile push sent: "+(push.sent||0)+", failed: "+(push.failureCount||0)+(push.error?" • "+push.error:""));
      }else{
        const nextNum=profiles.reduce((m,p)=>Math.max(m,Number(String(p.id).replace(/\D/g,""))||0),0)+1;
        const profileId=String(nextNum).padStart(3,"0");
        const profileRef=doc(db,"profiles",profileId);
        const biodataRef=doc(db,"profileBiodataPrivate",profileId);
        const contactRef=doc(db,"profileContact",profileId);
        const expiresAt=new Date(now+90*24*60*60*1000);
        const approvedGender=String(x.gender||"").trim().toLowerCase();
        if(approvedGender!=="male"&&approvedGender!=="female")throw new Error("Profile ka gender Male ya Female select nahi hai. Pehle submission data sahi karein.");
        const privateBiodata={
          profileId,gender:approvedGender,name:x.name||"",age:Number(x.age)||"",
          height:x.height||"",city:x.city||"",state:x.state||"",language:x.language||"",
          religion:x.religion||"Muslim",caste:x.community||"",education:x.education||"",
          occupation:x.occupation||"",maritalStatus:x.maritalStatus||"",description:x.about||"",
          updatedAt:serverTimestamp()
        };
        // Public cards contain only profile ID, gender and photo.
        // Private biodata/contact are written in protected collections.
        await runTransaction(db,async t=>{
          const [submissionSnap,profileSnap]=await Promise.all([t.get(subRef),t.get(profileRef)]);
          if(!submissionSnap.exists()||submissionSnap.data().status!=="pending")throw new Error("Request already process ho chuki hai.");
          if(profileSnap.exists())throw new Error("Profile ID "+profileId+" pehle se maujood hai. List refresh karke dobara Approve karein.");
          t.set(profileRef,{profileId,gender:approvedGender,photo:x.photo||"",photos:x.photo?[x.photo]:[],status:"active",verified:true,createdAt:serverTimestamp(),approvedAt:serverTimestamp(),expiresAt});
          t.set(doc(db,"publicProfiles",profileId),{profileId,gender:approvedGender,photo:x.photo||"",photos:x.photo?[x.photo]:[],status:"active",verified:true,createdAt:serverTimestamp(),approvedAt:serverTimestamp(),expiresAt});
          t.set(biodataRef,privateBiodata,{merge:true});
          t.set(contactRef,{profileId,phone:String(x.phone||"").replace(/\D/g,""),updatedAt:serverTimestamp()},{merge:true});
          t.update(subRef,{status:"approved",paymentStatus:"received",visibility:"public",profileId,approvedAt:serverTimestamp(),expiresAt,approvedBy:user.email,publicProfile:true,activityHistory:arrayUnion({action:"approved",by:user.email||"Admin",at:new Date()})});
        });
        const approvalMessage="Assalamu Alaikum "+(x.name||"User")+" ji,\nAapka Zara Nikah Service profile approve ho gaya hai.\nAapka profile public website par approve ho gaya hai.\nShukriya, Zara Nikah Service.";
        const ownerNotice=await notifyCustomer(x.uid,"Zara Nikah Service – Profile Approved",approvalMessage,"profile_approved");
        const audienceNotice=await notifyNewProfile(profileId,x.uid);
        const ownerPush=ownerNotice.push||{};
        const audiencePush=audienceNotice.push||{};
        setError("✓ Profile "+profileId+" live ho gayi. Owner in-app: "+(ownerNotice.saved?"saved":"failed")+", push: "+(ownerPush.sent||0)+" sent. Other registered users: "+audienceNotice.savedCount+"/"+audienceNotice.recipientCount+" in-app saved; mobile push "+(audiencePush.sent||0)+" sent, "+(audiencePush.failureCount||0)+" failed; no push token/device: "+Math.max(0,audienceNotice.savedCount-(audiencePush.sent||0)-(audiencePush.failureCount||0))+".");
      }
    }catch(e){setError("Profile approve nahi hui: "+e.message)}
    finally{setProcessingAccessId("")}
  }
  async function rejectProfileSubmission(x){
    if(!window.confirm("Is profile ko Reject karna hai? User dobara form bhar sakega."))return;
    try{
      await updateDoc(doc(db,"profileSubmissions",x.id),{status:"rejected",reviewedAt:serverTimestamp(),reviewedBy:user.email,activityHistory:arrayUnion({action:"rejected",by:user.email||"Admin",at:new Date()})});
      const notice=await notifyCustomer(x.uid,"Zara Nikah Service – Profile Update","Aapki profile request reject kar di gayi hai. Aap dobara profile form bhar sakte hain. Naye payment ke liye naya UTR use karein; purana UTR dobara accept nahi hoga.","profile_rejected");
      setError("Profile reject ho gayi. User ko dobara form bharne ka in-app message "+(notice.saved?"bhej diya":"save nahi ho saka")+". Purana UTR reuse nahi hoga.");
    }catch(e){setError("Reject nahi hua: "+e.message)}
  }

  async function saveProfileAdminNote(x){
    const note=window.prompt("Admin private note (sirf Admin ke liye):",x.adminNote||"");
    if(note===null)return;
    try{await updateDoc(doc(db,"profileSubmissions",x.id),{adminNote:note,adminNoteBy:user.email||"Admin",adminNoteAt:serverTimestamp()});setError("Admin note save ho gaya.");}
    catch(e){setError("Admin note save nahi hua: "+e.message)}
  }

  async function correctProfiles108to112ToMale(){
    const targetIds=["108","109","110","111","112"];
    if(!window.confirm("Profile No. 108, 109, 110, 111 aur 112 ko Male karna hai? Sirf Gender badlega; baaki biodata, photo aur payment records safe rahenge."))return;
    try{
      const targets=targetIds.map(id=>{
        const row=profileSubmissions.find(x=>String(x.profileId||"").replace(/\\D/g,"").replace(/^0+/,"")===id);
        if(!row||row.status!=="approved"||!row.profileId)throw new Error("Profile "+id+" ki approved submission nahi mili. Koi change nahi kiya gaya.");
        return {id,row};
      });
      for(const {id,row} of targets){
        const submissionRef=doc(db,"profileSubmissions",row.id);
        const profileRef=doc(db,"profiles",row.profileId);
        const biodataRef=doc(db,"profileBiodataPrivate",row.profileId);
        await runTransaction(db,async t=>{
          const [submissionSnap,profileSnap,biodataSnap]=await Promise.all([t.get(submissionRef),t.get(profileRef),t.get(biodataRef)]);
          if(!submissionSnap.exists()||!profileSnap.exists()||!biodataSnap.exists())throw new Error("Profile "+id+" ka submission/live/private record missing hai.");
          if(submissionSnap.data().status!=="approved"||String(submissionSnap.data().profileId)!==String(row.profileId))throw new Error("Profile "+id+" ka record badal gaya hai. Refresh karke check karein.");
          t.update(submissionRef,{gender:"male",editedAt:serverTimestamp(),editedBy:user.email||"Admin",activityHistory:arrayUnion({action:"gender_corrected_to_male",by:user.email||"Admin",at:new Date()})});
          t.update(profileRef,{gender:"male",updatedAt:serverTimestamp()});
          t.set(doc(db,"publicProfiles",row.profileId),{profileId:row.profileId,gender:"male",updatedAt:serverTimestamp()},{merge:true});
          t.update(biodataRef,{gender:"male",updatedAt:serverTimestamp()});
        });
      }
      setError("✓ Profile No. 108–112: sabhi 5 profiles Male kar di gayi hain. Baaki details aur payment records nahi badle.");
    }catch(e){setError("Gender correction poori nahi hui: "+e.message+" Refresh karke records check karein.");}
  }

  async function editProfileSubmission(x){
    const fields=[["name","Name"],["age","Age"],["height","Height"],["city","City"],["state","State"],["language","Language"],["religion","Religion"],["community","Community"],["education","Education"],["occupation","Occupation"],["maritalStatus","Marital Status"],["phone","Mobile"],["about","About"]];
    const changes={};
    for(const [key,label] of fields){const value=window.prompt(label+" (Cancel = edit band):",String(x[key]??""));if(value===null)return;changes[key]=key==="age"?(Number(value)||""):value;}
    try{
      const batch=writeBatch(db);
      batch.update(doc(db,"profileSubmissions",x.id),{...changes,editedAt:serverTimestamp(),editedBy:user.email||"Admin",activityHistory:arrayUnion({action:"edited",by:user.email||"Admin",at:new Date()})});
      if(x.status==="approved"&&x.profileId){
        const {phone:privatePhone,...privateChanges}=changes;
        const privateBiodata={...privateChanges};
        if(Object.prototype.hasOwnProperty.call(privateBiodata,"community")){privateBiodata.caste=privateBiodata.community;delete privateBiodata.community;}
        if(Object.prototype.hasOwnProperty.call(privateBiodata,"about")){privateBiodata.description=privateBiodata.about;delete privateBiodata.about;}
        batch.set(doc(db,"profileBiodataPrivate",x.profileId),{...privateBiodata,updatedAt:serverTimestamp()},{merge:true});
        batch.set(doc(db,"profileContact",x.profileId),{profileId:x.profileId,phone:String(privatePhone||"").replace(/\D/g,""),updatedAt:serverTimestamp()},{merge:true});
      }
      await batch.commit();
      setError("Profile details update ho gayi.");
    }catch(e){setError("Profile edit nahi hui: "+e.message)}
  }

  async function deleteProfileSubmission(x){
    if(!window.confirm("Profile ko Delete/Archive karna hai? User dobara form bhar sakega. Purana UTR duplicate-check mein rahega."))return;
    try{
      const submissionRef=doc(db,"profileSubmissions",x.id);
      await runTransaction(db,async t=>{
        const submissionSnap=await t.get(submissionRef);
        if(!submissionSnap.exists())throw new Error("Profile submission nahi mili.");
        const submission=submissionSnap.data();
        if(submission.status==="deleted")throw new Error("Ye profile pehle hi delete/archive ho chuki hai.");
        let profileRef=null;
        let profileSnap=null;
        if(submission.profileId||x.profileId){
          const profileId=submission.profileId||x.profileId;
          profileRef=doc(db,"profiles",profileId);
          profileSnap=await t.get(profileRef);
        }
        if(profileRef&&profileSnap?.exists()&&profileSnap.data().status!=="deleted"){
          // Keep this update within the public-profile rules allowlist.
          t.update(profileRef,{status:"deleted",updatedAt:serverTimestamp()});
          t.set(doc(db,"publicProfiles",profileId),{profileId,status:"deleted",updatedAt:serverTimestamp()},{merge:true});
        }
        t.update(submissionRef,{
          status:"deleted",
          deletedAt:serverTimestamp(),
          deletedBy:user.email||"Admin",
          publicProfile:false,
          activityHistory:arrayUnion({action:"deleted",by:user.email||"Admin",at:new Date()})
        });
      });
      const notice=await notifyCustomer(x.uid,"Zara Nikah Service – Profile Removed","Aapki purani profile request Admin ne remove kar di hai. Aap dobara form bhar sakte hain. Naye payment ke liye naya UTR use karein; purana UTR dobara accept nahi hoga.","profile_deleted");
      setError("Profile delete/archive ho gayi. User ko dobara form bharne ka in-app message "+(notice.saved?"bhej diya":"save nahi ho saka")+". Purana UTR reuse nahi hoga.");
    }catch(e){setError("Delete nahi hua: "+e.message)}
  }

  async function approveAccess(x){
    if(processingAccessId)return;
    if(x.status!=="pending"){setError("Ye request pehle hi process ho chuki hai. Status refresh karke check karein.");return;}
    setProcessingAccessId(x.id);
    setError("✓ Approve button click hua — request process ho rahi hai. Thoda intezar karein...");
    try{
      const amount=Number(x.amount);
      const allowedAmounts=x.type==="biodata"?[99,100]:[299,500];
      if(!allowedAmounts.includes(amount))throw new Error("Access amount valid nahi hai.");
      const reqRef=doc(db,"paidAccessRequests",x.id);
      const unlockRef=doc(db,x.type==="biodata"?"biodataUnlocks":"mobileAccess",x.uid+"_"+x.profileId);
      const txRef=doc(db,"walletTransactions",x.id+"_payment");
      const userRef=doc(db,"users",x.uid);

      await runTransaction(db,async t=>{
        const reqSnap=await t.get(reqRef);
        if(!reqSnap.exists())throw new Error("Access request nahi mili.");
        const req=reqSnap.data();
        if(req.status!=="pending")throw new Error("Ye request already process ho chuki hai.");
        if(req.uid!==x.uid)throw new Error("Access request user mismatch hai.");
        if(req.type!=="biodata" && req.type!=="mobile")throw new Error("Access type invalid hai.");
        const allowedReqAmounts=req.type==="biodata"?[99,100]:[299,500];
        if(!allowedReqAmounts.includes(Number(req.amount)))throw new Error("Access request amount mismatch hai.");
        if(req.profileId!==x.profileId || req.type!==x.type || Number(req.amount)!==amount)throw new Error("Access request data mismatch hai.");
        if(!["wallet","upi","qr","upi_id_or_qr"].includes(req.paymentMethod))throw new Error("Payment method valid nahi hai.");
        if(req.paymentMethod==="wallet" && req.utr!=="")throw new Error("Wallet request me UTR nahi hona chahiye.");
        if(req.paymentMethod==="wallet" && req.utrClaimId)throw new Error("Wallet request me UTR claim nahi hona chahiye.");
        if(req.paymentMethod!=="wallet" && (!req.utr || !["upi","qr","upi_id_or_qr"].includes(req.paymentMethod) || !req.utrClaimId))throw new Error("UPI/QR request incomplete hai.");
        if(req.paymentMethod!=="wallet"){
          // Never approve a UPI/QR access request without its unique UTR claim.
          // Admin must still verify the payment in the bank/UPI app before approving.
          if(!req.utrClaimId || req.utrClaimId!==String(req.utr||"").toLowerCase())throw new Error("Access UTR claim missing ya invalid hai.");
          const claimSnap=await t.get(doc(db,"paymentUtrClaims",req.utrClaimId));
          if(!claimSnap.exists())throw new Error("Access UTR claim nahi mila. Is request ko approve na karein.");
          const claim=claimSnap.data();
          if(claim.uid!==req.uid || claim.kind!=="access" || claim.profileId!==req.profileId || claim.type!==req.type || Number(claim.amount)!==Number(req.amount) || claim.requestId!==x.id || claim.utr!==req.utr)throw new Error("Access UTR claim mismatch hai.");
        }

        const profileSnap=await t.get(doc(db,"profiles",req.profileId));
        if(!profileSnap.exists() || profileSnap.data().status==="deleted"){
          throw new Error("Ye profile ab active nahi hai.");
        }

        const unlockSnap=await t.get(unlockRef);
        if(unlockSnap.exists() && unlockSnap.data().status==="approved"){
          // A legacy/stale pending request can remain after an earlier request was approved.
          // Never grant the same access twice. Close this duplicate request cleanly instead
          // of showing an approval error forever.
          t.update(reqRef,{
            status:"rejected",
            rejectedAt:serverTimestamp(),
            rejectionReason:"access_already_approved"
          });
          if(req.lockId)t.delete(doc(db,"pendingPaymentLocks",req.lockId));
          return;
        }

        let balanceAfter=null;
        if(req.paymentMethod==="wallet"){
          const userSnap=await t.get(userRef);
          if(!userSnap.exists())throw new Error("User wallet nahi mila.");
          const balance=Number(userSnap.data().walletBalance||0);
          if(balance<amount)throw new Error("User Wallet Balance ₹"+balance+" hai. ₹"+amount+" available nahi hai.");
          balanceAfter=balance-amount;
          t.set(userRef,{walletBalance:balanceAfter,lastPayment:amount},{merge:true});
        }

        t.set(unlockRef,{
          uid:x.uid,profileId:x.profileId,amount,status:"approved",
          type:x.type,approvedAt:serverTimestamp(),paymentMethod:req.paymentMethod||"upi"
        },{merge:true});
        t.update(reqRef,{status:"approved",approvedAt:serverTimestamp(),approvedPaymentMethod:req.paymentMethod||"upi"});
        if(req.lockId)t.delete(doc(db,"pendingPaymentLocks",req.lockId));
        t.set(txRef,{
          uid:x.uid,
          type:x.type==="biodata"?"biodata_unlock":"mobile_access",
          amount,
          profileId:x.profileId,
          utr:x.utr||"",
          requestId:x.id,
          paymentMethod:req.paymentMethod||"upi",
          direction:req.paymentMethod==="wallet"?"debit":"none",
          signedAmount:req.paymentMethod==="wallet"?-amount:0,
          balanceAfter,
          status:"approved",
          createdAt:serverTimestamp()
        },{merge:true});
      });
      const finalReq=await getDoc(reqRef);
      if(finalReq.exists()&&finalReq.data().status==="approved"){
        const notice=await notifyCustomer(x.uid,"पेमेंट अप्रूव हो गया","Profile "+x.profileId+" ka "+(x.type==="biodata"?"Biodata":"Mobile Number")+" access approve ho gaya hai.","payment_approved");
        const push=notice.push||{};
        setError("✓ Payment aur access approve ho gaya. User in-app notification: "+(notice.saved?"saved":"failed")+" • Mobile push sent: "+(push.sent||0)+", failed: "+(push.failureCount||0)+(push.error?" • "+push.error:""));
      }else{
        setError("Request process hui, lekin status approved nahi mila. Refresh karke check karein.");
      }
    }catch(e){setError("✕ Approve button click hua, lekin approval fail hua: "+e.message)}
    finally{setProcessingAccessId("");}
  }
  async function rejectAccess(x){if(!confirm("Request reject karein?"))return;try{await runTransaction(db,async t=>{const ref=doc(db,"paidAccessRequests",x.id);const s=await t.get(ref);if(!s.exists()||s.data().status!=="pending")throw new Error("Request already process ho chuki hai.");t.update(ref,{status:"rejected",rejectedAt:serverTimestamp()});if(s.data().lockId)t.delete(doc(db,"pendingPaymentLocks",s.data().lockId));});}catch(e){setError("Access reject nahi hua: "+e.message)}}
  async function revokeApprovedAccess(x){
    if(!confirm("Approved payment ka private biodata/mobile access band karein? Payment record safe rahega. Wallet refund nahi hoga."))return;
    try{
      const reqRef=doc(db,"paidAccessRequests",x.id);
      const unlockRef=doc(db,x.type==="biodata"?"biodataUnlocks":"mobileAccess",(x.uid||"")+"_"+(x.profileId||""));
      const txRef=doc(db,"walletTransactions",x.id+"_payment");
      await runTransaction(db,async t=>{
        const rs=await t.get(reqRef);
        const us=await t.get(unlockRef);
        const ts=await t.get(txRef);
        if(!rs.exists())throw new Error("Payment request nahi mili.");
        const req=rs.data();
        if(req.status!=="approved")throw new Error("Request approved nahi hai. Refresh karke check karein.");
        if(req.uid!==x.uid||req.profileId!==x.profileId||req.type!==x.type)throw new Error("Request details match nahi karti.");
        t.update(reqRef,{status:"rejected",rejectedAt:serverTimestamp(),rejectionReason:"admin_revoked_approved_access"});
        if(us.exists())t.update(unlockRef,{status:"revoked",revokedAt:serverTimestamp(),revokedBy:user.email});
        if(ts.exists())t.update(txRef,{status:"rejected",rejectedAt:serverTimestamp()});
        if(req.lockId)t.delete(doc(db,"pendingPaymentLocks",req.lockId));
      });
      setError("Access band kar diya. Payment history safe rakhi gayi; wallet refund nahi hua.");
    }catch(e){setError("Access band nahi hua: "+e.message)}
  }
  async function deleteAccessRequest(x){
    if(!confirm("Is payment request ko delete karein? Agar approved hai to uska biodata/mobile access bhi band hoga aur linked payment transaction delete hogi. UTR claim duplicate payment rokne ke liye safe rakha jayega. Wallet refund nahi hoga."))return;
    try{
      const reqRef=doc(db,"paidAccessRequests",x.id);
      const unlockPath=x.type==="biodata"?"biodataUnlocks":"mobileAccess";
      const unlockRef=doc(db,unlockPath,(x.uid||"")+"_"+(x.profileId||""));
      const txRef=doc(db,"walletTransactions",x.id+"_payment");
      await runTransaction(db,async t=>{
        const rs=await t.get(reqRef);
        const us=await t.get(unlockRef);
        const ts=await t.get(txRef);
        if(!rs.exists())throw new Error("Payment request nahi mili. Page refresh karke dobara check karein.");
        const req=rs.data();
        if(req.uid!==x.uid||req.profileId!==x.profileId||req.type!==x.type)throw new Error("Request details match nahi karti; safety ke liye delete roka gaya.");
        if(us.exists())t.delete(unlockRef);
        if(ts.exists())t.delete(txRef);
        if(req.lockId)t.delete(doc(db,"pendingPaymentLocks",req.lockId));
        t.delete(reqRef);
      });
      setError("Payment request delete ho gayi aur related access band kar diya. UTR claim duplicate payment safety ke liye rakha gaya hai; wallet refund nahi hua.");
    }catch(e){setError("Request delete nahi hui: "+e.message)}
  }
  async function rejectTransaction(x){
    if(!confirm("Is payment ko REJECT karke user ka biodata/mobile access band karein? Wallet refund apne-aap nahi hoga."))return;
    try{
      const reqId=x.requestId;
      if(!reqId)throw new Error("Request ID nahi hai; is transaction se access request identify nahi ho rahi.");
      const reqRef=doc(db,"paidAccessRequests",reqId);
      const unlockPath=x.type==="biodata_unlock"?"biodataUnlocks":x.type==="mobile_access"?"mobileAccess":null;
      if(!unlockPath)throw new Error("Reject sirf biodata/mobile access payment par available hai.");
      const unlockRef=doc(db,unlockPath,(x.uid||"")+"_"+(x.profileId||""));
      await runTransaction(db,async t=>{
        const rs=await t.get(reqRef);
        const us=await t.get(unlockRef);
        if(!rs.exists())throw new Error("Related payment request nahi mili. Access ko safely verify nahi kar sakte.");
        if(rs.data().uid!==x.uid||rs.data().profileId!==x.profileId)throw new Error("Transaction aur request details match nahi karte.");
        t.update(reqRef,{status:"rejected",rejectedAt:serverTimestamp(),rejectionReason:"admin_rejected_from_transactions"});
        if(us.exists())t.update(unlockRef,{status:"revoked",revokedAt:serverTimestamp(),revokedBy:user.email});
        t.update(doc(db,"walletTransactions",x.id),{status:"rejected",rejectedAt:serverTimestamp()});
        if(rs.data().lockId)t.delete(doc(db,"pendingPaymentLocks",rs.data().lockId));
      });
      setError("Payment rejected. Related biodata/mobile access band kar diya gaya. Wallet refund nahi hua.");
    }catch(e){setError("Payment reject nahi hua: "+e.message)}
  }
  async function deleteTransaction(x){
    if(!confirm("Is transaction ko delete karne se transaction record, related payment request aur uska biodata/mobile access delete/revoke ho jayega. UTR claim duplicate-payment protection ke liye rahega. Wallet refund nahi hoga. Kya aap sure hain?"))return;
    try{
      const reqId=x.requestId;
      const reqRef=reqId?doc(db,"paidAccessRequests",reqId):null;
      const unlockPath=x.type==="biodata_unlock"?"biodataUnlocks":x.type==="mobile_access"?"mobileAccess":null;
      const unlockRef=unlockPath&&x.uid&&x.profileId?doc(db,unlockPath,x.uid+"_"+x.profileId):null;
      await runTransaction(db,async t=>{
        const ts=await t.get(doc(db,"walletTransactions",x.id));
        if(!ts.exists())return;
        const rs=reqRef?await t.get(reqRef):null;
        const us=unlockRef?await t.get(unlockRef):null;
        if(rs?.exists()&&rs.data().lockId)t.delete(doc(db,"pendingPaymentLocks",rs.data().lockId));
        if(rs?.exists())t.delete(reqRef);
        if(us?.exists())t.delete(unlockRef);
        t.delete(doc(db,"walletTransactions",x.id));
      });
      setError("Transaction, related request aur access record delete/revoke kar diya. UTR safety claim rakha gaya; wallet refund nahi hua.");
    }catch(e){setError("Transaction delete nahi hua: "+e.message)}
  }

  async function savePayment(e){
    e.preventDefault();try{
      const upiValue=upi.trim();
      if(upiValue && !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,100}$/.test(upiValue)){
        throw new Error("UPI ID format sahi nahi hai. Example: name@bank");
      }
      let qr="";const old=await getDoc(doc(db,"settings","payment"));if(old.exists())qr=old.data().qrUrl||"";
      if(qrFile){if(!qrFile.type.startsWith("image/")||qrFile.size>5*1024*1024)throw new Error("QR image 5 MB se chhoti honi chahiye.");const url=URL.createObjectURL(qrFile);try{const img=new Image();img.src=url;await new Promise((res,rej)=>{img.onload=res;img.onerror=rej});const c=document.createElement("canvas");const s=Math.min(1,600/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.round(img.naturalWidth*s);c.height=Math.round(img.naturalHeight*s);c.getContext("2d").drawImage(img,0,0,c.width,c.height);qr=c.toDataURL("image/png");
      if(qr.length>300000)throw new Error("QR image bahut badi hai. Chhoti/clear QR image upload karein.");}finally{URL.revokeObjectURL(url)}}
      await setDoc(doc(db,"settings","payment"),{upiId:upi.trim(),qrUrl:qr,updatedAt:serverTimestamp()},{merge:true});setQrFile(null);setQrPreview(qr);alert("Payment settings save ho gayi.")
    }catch(e){setError(e.message)}
  }

  async function saveSocial(e){e.preventDefault();try{await setDoc(doc(db,"settings","social"),{...social,updatedAt:serverTimestamp()},{merge:true});alert("Social links save ho gaye.")}catch(e){setError(e.message)}}

  async function saveTicker(e){e.preventDefault();setTickerSaving(true);setError("");try{await setDoc(doc(db,"settings","homeTicker"),{text:tickerText.trim().slice(0,300),updatedAt:serverTimestamp()},{merge:true});setError("Scrolling text website par update ho gaya.");}catch(e){setError("Scrolling text save nahi hua: "+e.message)}finally{setTickerSaving(false)}}

  async function deleteAppearance(){
    if(!confirm("Website wallpaper permanently delete karein?"))return;
    setError("");
    try{
      await setDoc(doc(db,"settings","appearance"),{wallpaper:"",updatedAt:serverTimestamp()},{merge:true});
      setWallFile(null);setWallPreview("");
      alert("Website wallpaper delete ho gaya.");
    }catch(e){setError("Wallpaper delete nahi hua: "+e.message)}
  }

  async function savePages(e){
    e.preventDefault();setError("");
    try{await setDoc(doc(db,"settings","legalPages"),{...pages,updatedAt:serverTimestamp()},{merge:true});alert("Website pages save ho gaye.");}
    catch(e){setError(e.message)}
  }

  async function saveBranding(e){
    e.preventDefault();setError("");
    try{
      let logo="",appIcon="",appIcon192="",appIcon512="",splash="";
      const old=await getDoc(doc(db,"settings","branding"));
      if(old.exists()){
        logo=old.data().logo||"";
        appIcon=old.data().appIcon||old.data().appIcon512||"";
        appIcon192=old.data().appIcon192||"";
        appIcon512=old.data().appIcon512||appIcon;
        splash=old.data().splash||"";
      }
      async function compressImage(file,label,maxSize=100000){
        if(!file)return "";
        if(!file.type.startsWith("image/")||file.size>5*1024*1024)throw new Error(label+" image 5 MB se chhoti honi chahiye.");
        const url=URL.createObjectURL(file);
        try{
          const img=new Image();img.src=url;
          await new Promise((res,rej)=>{img.onload=res;img.onerror=rej});
          const canvas=document.createElement("canvas");
          const scale=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight));
          canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
          canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
          const ctx=canvas.getContext("2d");
          ctx.clearRect(0,0,canvas.width,canvas.height);
          ctx.drawImage(img,0,0,canvas.width,canvas.height);
          let q=.86,data=canvas.toDataURL("image/webp",q);
          while(data.length>maxSize&&q>.35){q-=.06;data=canvas.toDataURL("image/webp",q)}
          if(data.length>maxSize)throw new Error(label+" image bahut badi hai. Chhoti image upload karein.");
          return data;
        }finally{URL.revokeObjectURL(url)}
      }
      async function makePwaIcon(file,label,size,maxSize=80000){
        if(!file)return "";
        if(!file.type.startsWith("image/")||file.size>5*1024*1024)throw new Error(label+" image 5 MB se chhoti honi chahiye.");
        const url=URL.createObjectURL(file);
        try{
          const img=new Image();img.src=url;
          await new Promise((res,rej)=>{img.onload=res;img.onerror=rej});
          const canvas=document.createElement("canvas");
          canvas.width=size;canvas.height=size;
          const ctx=canvas.getContext("2d");
          ctx.clearRect(0,0,size,size);
          const pad=Math.round(size*.08);
          const box=size-pad*2;
          const scale=Math.min(box/img.naturalWidth,box/img.naturalHeight,1);
          const w=Math.max(1,Math.round(img.naturalWidth*scale));
          const h=Math.max(1,Math.round(img.naturalHeight*scale));
          const x=Math.round((size-w)/2);
          const y=Math.round((size-h)/2);
          ctx.drawImage(img,x,y,w,h);
          let q=.9,data=canvas.toDataURL("image/webp",q);
          while(data.length>maxSize&&q>.35){q-=.07;data=canvas.toDataURL("image/webp",q)}
          if(data.length>maxSize)throw new Error(label+" icon bahut badi hai. Simple/square logo upload karein.");
          return data;
        }finally{URL.revokeObjectURL(url)}
      }
      async function compressSplash(file){
        if(!file)return "";
        if(!file.type.startsWith("image/"))throw new Error("Sirf image upload karein.");
        if(file.size>25*1024*1024)throw new Error("Image file 25 MB se chhoti honi chahiye.");
        const url=URL.createObjectURL(file);
        try{
          const img=new Image();img.src=url;
          await new Promise((res,rej)=>{img.onload=res;img.onerror=rej});
          // Kisi bhi width/height/ratio ki image ko standard full-screen
          // portrait canvas me automatically set karein.
          const targetW=1080,targetH=1920;
          const canvas=document.createElement("canvas");
          canvas.width=targetW;canvas.height=targetH;
          const ctx=canvas.getContext("2d");
          if(!ctx)throw new Error("Image processor available nahi hai.");
          // Cover resize: image ko stretch nahi karna, proportion same rakhein.
          const scale=Math.max(targetW/img.naturalWidth,targetH/img.naturalHeight);
          const drawW=Math.max(1,Math.round(img.naturalWidth*scale));
          const drawH=Math.max(1,Math.round(img.naturalHeight*scale));
          const x=Math.round((targetW-drawW)/2);
          const y=Math.round((targetH-drawH)/2);
          // Har ratio ki image ko screen-fill banane ke liye centre crop.
          ctx.fillStyle="#0b0714";
          ctx.fillRect(0,0,targetW,targetH);
          ctx.drawImage(img,x,y,drawW,drawH);
          // File size bhi automatically compress hota rahe.
          let q=.82,data=canvas.toDataURL("image/jpeg",q);
          while(data.length>500000&&q>.30){
            q-=.06;
            data=canvas.toDataURL("image/jpeg",q);
          }
          if(data.length>500000){
            q=.24;
            data=canvas.toDataURL("image/jpeg",q);
          }
          if(data.length>500000)throw new Error("Image process nahi ho paayi. Thodi chhoti file try karein.");
          return data;
        }finally{URL.revokeObjectURL(url)}
      }
      if(logoFile)logo=await compressImage(logoFile,"Website Logo");
      if(splashFile)splash=await compressSplash(splashFile);
      if(appLogoFile){
        appIcon512=await makePwaIcon(appLogoFile,"App Icon",512);
        appIcon192=await makePwaIcon(appLogoFile,"App Icon",192);
        appIcon=appIcon512;
      }
      await setDoc(doc(db,"settings","branding"),{
        logo,
        appIcon,
        appIcon192,
        appIcon512,
        splash,
        updatedAt:serverTimestamp()
      },{merge:true});
      setLogoFile(null);setAppLogoFile(null);setSplashFile(null);
      setLogoPreview(logo);setAppLogoPreview(appIcon512||appIcon);setSplashPreview(splash);
      try{window.localStorage.setItem("zaraBrandingCache",JSON.stringify({logo,appIcon:appIcon512||appIcon,splash}));window.dispatchEvent(new Event("zara-branding-updated"))}catch(e){}
      alert("Logo aur App Opening Image save ho gayi.");
    }catch(e){setError(e.message)}
  }

  async function saveAppearance(e){
    e.preventDefault();setError("");
    try{
      let wallpaper="";
      const old=await getDoc(doc(db,"settings","appearance"));
      if(old.exists())wallpaper=old.data().wallpaper||"";
      if(wallFile){
        if(!wallFile.type.startsWith("image/")||wallFile.size>5*1024*1024)throw new Error("Wallpaper image 5 MB se chhoti honi chahiye.");
        const url=URL.createObjectURL(wallFile);
        try{
          const img=new Image();img.src=url;
          await new Promise((res,rej)=>{img.onload=res;img.onerror=rej});
          const canvas=document.createElement("canvas");
          const scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
          canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
          canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
          canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
          wallpaper=canvas.toDataURL("image/jpeg",0.78);
          if(wallpaper.length>500000)throw new Error("Wallpaper bahut badi hai. Chhoti image upload karein.");
        }finally{URL.revokeObjectURL(url)}
      }
      await setDoc(doc(db,"settings","appearance"),{wallpaper,updatedAt:serverTimestamp()},{merge:true});
      setWallFile(null);setWallPreview(wallpaper);alert("Appearance settings save ho gayi.");
    }catch(e){setError(e.message)}
  }

  if(user===undefined)return <main><section className="admin cardPage"><h1>Loading...</h1></section></main>;
  if(!user)return <main><section className="admin cardPage"><div className="adminIcon">🔐</div><h1>Admin Login</h1><button className="primaryAction" onClick={login}>Google Login →</button>{error&&<div className="errorBox">{error}</div>}</section></main>;
  if(!ADMINS.includes(user.email?.toLowerCase()))return <main><section className="admin cardPage"><div className="adminIcon">🚫</div><h1>Access Denied</h1><button className="backAction" onClick={logout}>Logout</button></section></main>;

  const pendingBiodataCount=requests.filter(x=>x.type==="biodata"&&x.status==="pending"&&Number(x.amount)===100).length;
  const pendingMobileCount=requests.filter(x=>x.type==="mobile"&&x.status==="pending"&&Number(x.amount)===500).length;
  const pendingRechargeCount=recharges.filter(x=>x.status==="pending").length;

  // Group payment submissions by UID/email so each person appears only once.
  const paymentActivityByUser=new Map();
  const addPaymentActivity=(record,kind)=>{
    const uid=String(record.uid||record.userUid||"").trim();
    const email=String(record.email||"").trim().toLowerCase();
    const key=uid||email;
    if(!key)return;
    if(!paymentActivityByUser.has(key))paymentActivityByUser.set(key,{key,uid,email,activities:[]});
    paymentActivityByUser.get(key).activities.push({ ...record, kind });
  };
  profileSubmissions.forEach(x=>addPaymentActivity(x,"Profile Registration"));
  requests.forEach(x=>addPaymentActivity(x,"Access Request"));
  recharges.forEach(x=>addPaymentActivity(x,"Wallet Recharge"));
  const paymentSubmittedUsers=[...paymentActivityByUser.values()].map(entry=>({
    ...entry,
    user:users.find(u=>(entry.uid&&(u.uid||u.id)===entry.uid)||(entry.email&&String(u.email||"").toLowerCase()===entry.email))
  })).sort((a,b)=>{
    const latest=x=>Math.max(0,...x.activities.map(v=>v.createdAt?.toMillis?.()||0));
    return latest(b)-latest(a);
  });
  const paymentSubmittedKeys=new Set(paymentSubmittedUsers.map(x=>x.uid||x.email).filter(Boolean));
  const googleOnlyUsers=authUsers.filter(x=>{
    const uid=String(x.uid||"").trim();
    const email=String(x.email||"").trim().toLowerCase();
    return !paymentSubmittedKeys.has(uid)&&!paymentSubmittedKeys.has(email);
  }).map(x=>{
    const saved=users.find(u=>(u.uid||u.id)===x.uid)||{};
    return {...saved,...x,id:x.uid,uid:x.uid,email:x.email||saved.email||"",name:x.displayName||saved.name||"",photoURL:x.photoURL||saved.photoURL||""};
  });

  const nav=[["dashboard","🏠 Dashboard"],["users","👥 Google Login Only"],["paymentUsers","💳 Payment Submitted Users"],["chats",`💬 Customer Chats${chats.filter(x=>x.unreadForAdmin).length?` • ${chats.filter(x=>x.unreadForAdmin).length} NEW`:""}`],["profileSubmissions",`➕ New Profiles${profileSubmissions.filter(x=>x.status==="pending").length?` • ${profileSubmissions.filter(x=>x.status==="pending").length} PENDING`:""}`],["biodata","📋 Biodata"],["access100",`₹99 Biodata Payments${pendingBiodataCount?` • ${pendingBiodataCount} PENDING`:""}`],["access500",`₹299 Mobile Payments${pendingMobileCount?` • ${pendingMobileCount} PENDING`:""}`],["wallet",`💰 Wallet / Recharge${pendingRechargeCount?` • ${pendingRechargeCount} PENDING`:""}`],["transactions","🧾 Transactions"],["posts","📢 Admin Posts"],["notifications","🔔 Send Notification"],["faqs",`❓ FAQ Management (${faqs.length})`],["settings","⚙️ Settings"]];

  return <main><section className="admin dashboardPage">
    <div className="dashTop"><div><span className="eyebrow">ZARA NIKAH SERVICE</span><h1>Central Admin Board</h1><p>Users, biodata, payments, wallet aur access sab ek jagah.</p></div><button className="logout" onClick={logout}>🚪 Logout</button></div>
    <div className="adminUser">👤 <span>Admin</span> <b>{user.email}</b></div>
    <div className="adminNav">{nav.map(n=><button key={n[0]} className={tab===n[0]?"active":""} onClick={()=>n[0]==="biodata"?router.push("/admin/biodata"):setTab(n[0])}>{n[1]}</button>)}</div>
    <div ref={adminContentRef} className="adminTabContent" id="admin-tab-content">
    {error&&<div className="errorBox">{error}</div>}

    {tab==="dashboard"&&<div className="dashboardGrid">
      <div className="statCard" role="button" tabIndex={0} onClick={()=>setTab("users")} onKeyDown={e=>e.key==="Enter"&&setTab("users")}><span className="statIcon">👥</span><small>Total Login Accounts</small><strong>{authUsers.length}</strong><small>All Users खोलें →</small></div><div className="statCard" role="button" tabIndex={0} onClick={()=>setTab("users")} onKeyDown={e=>e.key==="Enter"&&setTab("users")}><span className="statIcon">🟢</span><small>Abhi Online</small><strong>{presence.filter(p=>p.isOnline&&p.lastSeen?.toMillis&&Date.now()-p.lastSeen.toMillis()<120000).length}</strong><small>Last 2 minutes में active</small></div>
      <div className="statCard"><span className="statIcon">📋</span><small>Biodata</small><strong>{profiles.length}</strong></div>
      <div className="statCard" role="button" tabIndex={0} onClick={()=>setTab("access100")} onKeyDown={e=>e.key==="Enter"&&setTab("access100")}><span className="statIcon">₹99</span><small>Pending Biodata</small><strong>{requests.filter(x=>x.status==="pending"&&x.type==="biodata").length}</strong><small>Click करके पूरी list देखें →</small></div>
      <div className="statCard" role="button" tabIndex={0} onClick={()=>setTab("access500")} onKeyDown={e=>e.key==="Enter"&&setTab("access500")}><span className="statIcon">₹299</span><small>Pending Mobile</small><strong>{requests.filter(x=>x.status==="pending"&&x.type==="mobile").length}</strong><small>Click करके पूरी list देखें →</small></div>
      <div className="statCard" role="button" tabIndex={0} onClick={()=>setTab("wallet")} onKeyDown={e=>e.key==="Enter"&&setTab("wallet")}><span className="statIcon">💰</span><small>Pending Recharge</small><strong>{recharges.filter(x=>x.status==="pending").length}</strong><small>Click करके पूरी list देखें →</small></div>
    </div>}

    {tab==="chats"&&<div className="adminList"><div className="listHead"><h3>💬 Private Customer Chats</h3><span>{chats.length} conversations</span></div><div style={{display:"grid",gridTemplateColumns:"minmax(190px,.8fr) minmax(0,1.5fr)",gap:14}}><div style={{display:"grid",gap:8,alignContent:"start"}}>{chats.map(x=><button type="button" key={x.id} onClick={()=>{setSelectedChatId(x.id);updateDoc(doc(db,"supportChats",x.id),{unreadForAdmin:false}).catch(()=>{});}} style={{textAlign:"left",padding:12,borderRadius:12,border:selectedChatId===x.id?"2px solid #7c3aed":"1px solid #e5d9ed",background:"#fff",overflowWrap:"anywhere"}}><b>{x.name||"Customer"}</b><small style={{display:"block"}}>{x.email||x.id}</small><small style={{display:"block",color:x.unreadForAdmin?"#b91c1c":"#76687e"}}>{x.unreadForAdmin?"● नया संदेश":x.lastMessage||"No messages"}</small></button>)}{!chats.length&&<p>Abhi koi customer chat nahi aayi.</p>}</div><div>{selectedChatId?<><div style={{background:"#f8f5fb",borderRadius:14,padding:12,height:360,overflowY:"auto",display:"flex",flexDirection:"column",gap:9}}>{chatMessages.map(m=><div key={m.id} style={{alignSelf:m.senderRole==="admin"?"flex-end":"flex-start",maxWidth:"88%",background:m.senderRole==="admin"?"#ede9fe":"#fff",border:"1px solid #e8dff0",borderRadius:12,padding:10}}><small>{m.senderRole==="admin"?"Admin":"Customer"} • {m.createdAt?.toDate?.()?.toLocaleString?.("en-IN")||""}</small><div style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{m.text}</div></div>)}{!chatMessages.length&&<p>Is customer ka pehla message abhi nahi aaya.</p>}</div><form className="adminBox" onSubmit={sendAdminReply}><textarea className="adminInput" rows="3" maxLength={3000} value={chatReply} onChange={e=>setChatReply(e.target.value)} placeholder="Customer ko jawab likhein..."/><button className="primaryAction" disabled={chatSending||!chatReply.trim()}>{chatSending?"Sending...":"📨 Reply Send karein"}</button></form></>:<p>Chat dekhne ke liye customer select karein.</p>}</div></div></div>}

    {tab==="users"&&<div className="adminList"><div className="listHead"><h3>👥 Sirf Google Login Users</h3><span>{googleOnlyUsers.length} accounts</span></div><p style={{margin:"0 0 12px",color:"#76687e"}}>Yeh list Firebase Authentication ke asli Google Login accounts se aati hai, sirf Firestore profile records se nahi.</p>{authUsersLoading&&<p>Google Login accounts load ho rahe hain...</p>}{authUsersError&&<div className="errorBox">{authUsersError}</div>}{googleOnlyUsers.map(x=>{const live=presence.find(p=>p.id===(x.uid||x.id));const online=!!(live?.isOnline&&live.lastSeen?.toMillis&&Date.now()-live.lastSeen.toMillis()<120000);return <div className="userAdminCard" key={x.id}><div className="rowProfile">{x.photoURL?<img src={x.photoURL} alt=""/>:<div className="rowPlaceholder">👤</div>}<div><b>{x.name||"Name not set"}</b><small>{x.email||""}</small><small>UID: {x.uid||x.id}</small><small style={{fontWeight:700,color:online?"#16803d":"#777"}}>{online?"🟢 ONLINE NOW":"⚪ Offline"}{live?.lastSeen?.toDate?" • Last seen: "+live.lastSeen.toDate().toLocaleString("en-IN"):""}</small></div></div><div className="userDetails"><span>💰 Wallet: ₹{x.walletBalance||0}</span><span>🔐 Access: {x.status||"pending"}</span></div></div>})}{!googleOnlyUsers.length&&<p>Abhi koi sirf Google Login wala account nahi hai.</p>}</div>}

    {tab==="paymentUsers"&&<div className="adminList"><div className="listHead"><h3>💳 Payment Submit Karne Wale Users</h3><span>{paymentSubmittedUsers.length} alag users</span></div><p style={{margin:"0 0 12px",color:"#76687e"}}>Profile Registration, Biodata/Mobile Access aur Wallet Recharge ki requests yahan UID/email ke hisaab se ek user ke andar group ki gayi hain.</p>{paymentSubmittedUsers.map(entry=><div className="userAdminCard" key={entry.key}><div className="rowProfile"><div className="rowPlaceholder">💳</div><div><b>{entry.user?.name||entry.activities[0]?.name||"Name not set"}</b><small>{entry.user?.email||entry.email||entry.activities[0]?.email||"-"}</small><small>UID: {entry.uid||entry.user?.uid||entry.user?.id||"-"}</small></div></div><div style={{display:"grid",gap:8,marginTop:10}}>{entry.activities.map((activity,index)=><div key={activity.id||index} style={{padding:10,border:"1px solid #e5d9ed",borderRadius:9,background:"#fff"}}><b>{activity.kind}</b><div>💰 Amount: ₹{activity.amount||"-"} • Status: <b>{String(activity.status||activity.paymentStatus||"pending").toUpperCase()}</b></div>{activity.profileId&&<div>📋 Profile ID: {activity.profileId}</div>}{activity.type&&<div>🔖 Type: {activity.type}</div>}{activity.utr&&<div>🧾 UTR: {activity.utr}</div>}<small>🕒 Submitted: {activity.createdAt?.toDate?.()?.toLocaleString?.("en-IN")||"-"}</small></div>)}</div></div>)}{!paymentSubmittedUsers.length&&<p>Abhi koi payment request submit nahi hui.</p>}</div>}

    {(tab==="access100"||tab==="access500")&&<div className="adminList"><div className="filterBar" style={{display:"grid",gridTemplateColumns:"1fr 2fr",gap:10,marginBottom:12}}><select className="adminInput" value={requestFilter} onChange={e=>setRequestFilter(e.target.value)}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All Status</option></select><input className="adminInput" placeholder="🔎 Profile ID / User / UTR search..." value={requestSearch} onChange={e=>setRequestSearch(e.target.value)}/></div><div className="listHead"><h3>{tab==="access100"?"₹99 Paid Biodata":"₹299 Paid Mobile / Contact"} Requests</h3><span>{requests.filter(x=>x.type===(tab==="access100"?"biodata":"mobile")).length}</span></div>{requests.filter(x=>x.type===(tab==="access100"?"biodata":"mobile")&&(requestFilter==="all"||x.status===requestFilter)).filter(x=>{const p=profiles.find(p=>p.id===x.profileId);const u=users.find(u=>u.id===x.uid||u.uid===x.uid);const q=requestSearch.trim().toLowerCase();return !q||(x.profileId+" "+(u?.name||"")+" "+(u?.email||"")+" "+(x.utr||"")).toLowerCase().includes(q)}).map(x=>{const p=profiles.find(p=>p.id===x.profileId);const u=users.find(u=>u.id===x.uid||u.uid===x.uid);return <div className="userAdminCard" key={x.id}><div className="rowProfile">{p?.photos?.[0]?<img src={p.photos[0]} alt=""/>:<div className="rowPlaceholder">📷</div>}<div><b>Profile {x.profileId}</b><small>{p?.name||p?.title||"Profile"} • {x.type==="biodata"?"Biodata":"Mobile Number"}</small><small>👤 Name: {u?.name||x.name||"User"}</small><small>📧 Email: {u?.email||x.email||"-"}</small><small>🆔 UID: {x.uid||u?.uid||u?.id||"-"}</small><small>📱 Phone: {x.phone||u?.phone||"-"}</small><small>💰 Amount: ₹{x.amount} • 📌 Status: {(x.status||"-").toUpperCase()}</small><div style={{marginTop:6,padding:"8px 10px",borderRadius:8,border:"1px solid rgba(0,0,0,.12)",fontWeight:700,overflowWrap:"anywhere"}}>🧾 UTR / Transaction ID: {x.utr||x.transactionId||"-"}</div><small>💳 Payment Method: {(x.paymentMethod||"-").toUpperCase()}</small><small>🗂️ Request ID: {x.id}</small><small>🔒 Lock ID: {x.lockId||"-"}</small><small>🕒 Submitted: {x.createdAt?.toDate?.()?.toLocaleString?.("en-IN")||"-"}</small></div></div><div className="cardButtons">{x.status==="pending"&&<button className="approve" disabled={!!processingAccessId} onClick={()=>approveAccess(x)} style={{opacity:processingAccessId===x.id?0.7:processingAccessId?0.65:1,cursor:processingAccessId?"wait":"pointer",minWidth:115}}>{processingAccessId===x.id?"⏳ Approving...":"✓ Approve"}</button>}{x.status==="pending"&&<button onClick={()=>rejectAccess(x)}>✕ Reject</button>}{x.status==="approved"&&<button onClick={()=>revokeApprovedAccess(x)} style={{color:"#b42318"}}>🚫 Revoke / Block Access</button>}<button onClick={()=>deleteAccessRequest(x)} style={{color:"#b42318"}}>🗑️ Delete</button></div></div>})}</div>}

    {tab==="wallet"&&<div className="adminList"><div className="listHead"><h3>💰 Wallet Recharge Requests</h3><span>{recharges.length}</span></div>{recharges.map(x=><div className="userAdminCard" key={x.id}><div><b>{x.name||"Name not set"}</b><small>📧 {x.email||"-"}</small><small>📱 {x.phone||"-"}</small><small>👤 UID: {x.uid}</small><small>💰 Recharge: ₹{x.amount}</small><small>🧾 UTR: {x.utr||"-"}</small><small>💳 Method: {(x.paymentMethod||"upi").toUpperCase()}</small><small>📌 Status: {x.status}</small><small>🔒 Lock: {x.lockId||"legacy request"}</small><small>🕒 {x.createdAt?.toDate?.()?.toLocaleString?.()||""}</small></div><div className="cardButtons">{x.status==="pending"&&<><button className="approve" onClick={()=>approveRecharge(x)}>✓ Approve & Credit ₹{x.amount}</button><button onClick={()=>rejectRecharge(x)}>✕ Reject</button></>}</div></div>)}</div>}

    {tab==="transactions"&&<div className="adminList"><div className="listHead"><h3>🧾 All Wallet / Payment Transactions</h3><span>{transactions.length}</span></div>{transactions.map(x=><div className="adminRow" key={x.id}><span><b>{x.type} • ₹{x.amount}</b><small>👤 UID: {x.uid||"-"}</small><small>📋 Profile ID: {x.profileId||"-"}</small><small>🧾 UTR / Transaction ID: {x.utr||"-"}</small><small>💳 Method: {(x.paymentMethod||"-").toUpperCase()} • Status: {(x.status||"-").toUpperCase()}</small><small>↔️ Direction: {x.direction||"-"} • Balance After: {x.balanceAfter==null?"-":"₹"+x.balanceAfter}</small><small>🗂️ Request ID: {x.requestId||"-"}</small><small>🕒 Date/Time: {x.createdAt?.toDate?.()?.toLocaleString?.("en-IN")||"-"}</small><div className="cardButtons" style={{marginTop:8}}>{["biodata_unlock","mobile_access"].includes(x.type)&&x.status!=="rejected"&&<button onClick={()=>rejectTransaction(x)}>✕ Reject / Block Access</button>}<button onClick={()=>deleteTransaction(x)} style={{color:"#b42318"}}>🗑️ Delete Full Record</button></div></span></div>)}</div>}

    {tab==="profileSubmissions"&&<div className="adminList"><div className="listHead"><h3>➕ User Profile Submissions — ₹299 / 3 months</h3><span>{profileSubmissions.filter(x=>x.status==="pending").length} Pending</span></div><div className="adminBox" style={{marginBottom:12}}><b>Gender Correction — Profile 108 to 112</b><p>Confirmed correction: in five approved profiles ko Female se Male kiya jayega.</p><button type="button" className="primaryAction" onClick={correctProfiles108to112ToMale}>✓ 108–112 ko Male karein</button></div>{profileSubmissions.slice().sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0)).map(x=><div className="userAdminCard" key={x.id} style={{marginBottom:12,background:x.status==="approved"?"#fff2b3":undefined,border:x.status==="approved"?"1px solid #e3c45b":undefined}}><div className="rowProfile">{x.photo?<img src={x.photo} alt="Profile photo"/>:<div className="rowPlaceholder">📷</div>}<div><b>{x.name||"New profile"} • {x.gender==="male"?"Male":"Female"}</b><small>Age: {x.age||"-"} • {x.city||"-"}, {x.state||""}</small><small>Education: {x.education||"-"} • Work: {x.occupation||"-"}</small><small>Email: {x.email||"-"} • UID: {x.uid||"-"}</small><small>UTR: {x.utr||"-"} • Fee: ₹{x.amount||299}</small><small>💳 Payment Status: <b>{String(x.paymentStatus||(x.status==="approved"?"received":"pending")).toUpperCase()}</b> • Request Status: {String(x.status||"pending").toUpperCase()}</small><small>Visibility: {x.visibility==="admin"?"Sirf Admin ko":"Website par sabko"}</small><small>Submitted: {x.createdAt?.toDate?.()?.toLocaleString?.("en-IN")||"-"}</small><small>About: {x.about||"-"}</small>{x.adminNote&&<small style={{display:"block",padding:8,background:"#fff7ed",borderRadius:7}}>📝 Admin Note: {x.adminNote} • By {x.adminNoteBy||"Admin"}</small>}{Array.isArray(x.activityHistory)&&x.activityHistory.length>0&&<small style={{display:"block",marginTop:6}}>📜 Activity: {x.activityHistory.map(h=>(h.action||"updated")+" — "+(h.by||"Admin")+" — "+(h.at?.toDate?.()?.toLocaleString?.("en-IN")||h.at?.toLocaleString?.("en-IN")||"time unavailable")).join(" | ")}</small>}</div></div><div className="cardButtons">{x.status==="pending"&&<><button className="approve" disabled={!!processingAccessId} onClick={()=>approveProfileSubmission(x)}>✓ Payment Verify & Approve</button><button onClick={()=>rejectProfileSubmission(x)}>✕ Reject</button></>}{x.status==="approved"&&<><b>{x.visibility==="admin"?"✓ Sirf Admin ke liye approved":"Live Profile ID: "+x.profileId}</b><button type="button" onClick={()=>openProfileApprovalWhatsApp(x)} style={{background:"#e8f7ee",color:"#126b3a",border:"1px solid #9bd5b1"}}>🟢 WhatsApp Approval Message</button></>}<button type="button" onClick={()=>editProfileSubmission(x)}>✏️ Edit Profile</button><button type="button" onClick={()=>saveProfileAdminNote(x)}>📝 Admin Note</button>{x.status!=="deleted"&&<button type="button" onClick={()=>deleteProfileSubmission(x)} style={{color:"#b42318"}}>🗑️ Delete</button>}</div></div>)}{!profileSubmissions.length&&<p>Abhi koi profile submission nahi aayi.</p>}</div>}

    {tab==="posts"&&<div className="adminList"><form className="adminBox" onSubmit={saveTicker}><h3>📣 Website Scrolling Text</h3><p>Yahan likha hua message website par Admin Posts ke bilkul upar chalta rahega. Isse badalne ke liye naya text likhkar Save karein.</p><textarea className="adminInput pageEditor" rows="2" maxLength={300} value={tickerText} onChange={e=>setTickerText(e.target.value)} placeholder="Jaise: Zara Nikah Service par naye rishte dekhein..."/><small>{tickerText.length}/300 characters</small><button className="primaryAction" disabled={tickerSaving}>{tickerSaving?"Saving...":"💾 Scrolling Text Save karein"}</button></form><form className="adminBox" onSubmit={publishPost}><h3>📢 {editingPostId?"Post Edit karein":"Website par nayi post likhein"}</h3><p>Har post ka text, photo aur colour alag se badal sakte hain. Post sabhi visitors ko dikhegi.</p><div style={{display:"flex",gap:10,flexWrap:"wrap",margin:"10px 0"}}><label>Selected text colour <input type="color" defaultValue="#b42318" onMouseDown={rememberPostSelection} onChange={e=>applyPostFormatting("foreColor",e.target.value)}/></label><label>Selected text size <select defaultValue="3" onMouseDown={rememberPostSelection} onChange={e=>applyPostFormatting("fontSize",e.target.value)}><option value="1">बहुत छोटा</option><option value="2">छोटा</option><option value="3">सामान्य</option><option value="4">बड़ा</option><option value="5">बहुत बड़ा</option><option value="6">Extra बड़ा</option><option value="7">सबसे बड़ा</option></select></label><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>applyPostFormatting("bold")}>B Bold</button><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>applyPostFormatting("italic")}>Italic</button><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>applyPostFormatting("underline")}>Underline</button></div><div ref={postEditorRef} contentEditable suppressContentEditableWarning onInput={e=>setPostText(e.currentTarget.innerText||"")} onPaste={e=>{e.preventDefault();const pasted=e.clipboardData?.getData("text/plain")||"";document.execCommand("insertText",false,pasted);setPostText(postEditorRef.current?.innerText||"")}} onMouseUp={rememberPostSelection} onKeyUp={rememberPostSelection} style={{minHeight:150,padding:12,border:"1px solid #cbd5e1",borderRadius:10,background:"#fff",color:"#222",outline:"none",whiteSpace:"pre-wrap"}}/><small>Jitna text select karenge, colour aur size sirf usi par lagega. Text: {postText.length}/5000 characters.</small><div style={{display:"flex",gap:12,flexWrap:"wrap",marginTop:12}}><label style={{display:"grid",gap:6}}>🟨 Post Background Colour<input type="color" value={postBackgroundColor} onChange={e=>setPostBackgroundColor(e.target.value)} style={{width:70,height:42}}/></label><label style={{display:"grid",gap:6}}>🔤 Text Colour<input type="color" value={postTextColor} onChange={e=>setPostTextColor(e.target.value)} style={{width:70,height:42}}/></label></div><label className="uploadBox" style={{display:"block",marginTop:12}}>🖼️ Post ki Photo / Image<input type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];if(f){setPostImageFile(f);setPostImageCleared(false);setPostImagePreview(URL.createObjectURL(f))}}}/><small>JPG, PNG ya WebP. Image automatically compress hogi.</small></label>{postImagePreview&&<div className="uploadPreview"><img src={postImagePreview} alt="Post preview"/><button type="button" className="backAction" onClick={()=>{setPostImageFile(null);setPostImagePreview("");setPostImageCleared(true)}}>❌ Image hataayein</button></div>}<div style={{display:"flex",gap:10,flexWrap:"wrap"}}><button className="primaryAction" disabled={saving}>{saving?(editingPostId?"Updating...":"Publishing..."):editingPostId?"💾 Post Update karein":"📢 Publish Post →"}</button>{editingPostId&&<button type="button" className="backAction" onClick={cancelEditPost}>Cancel Edit</button>}</div></form><div className="listHead"><h3>Published Posts</h3><span>{posts.length}</span></div>{posts.map(p=><article className="userAdminCard" key={p.id} style={{background:p.backgroundColor||"#fff",color:p.textColor||"#222",border:"1px solid #ddd"}}><div><b>📢 {p.createdAt?.toDate?.()?.toLocaleString?.("en-IN")||"Recent post"}</b>{p.image&&<img src={p.image} alt="Post image" style={{display:"block",width:"100%",maxWidth:520,maxHeight:360,objectFit:"contain",marginTop:10,borderRadius:12}}/>}<div style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",color:p.textColor||"inherit"}} dangerouslySetInnerHTML={{__html:sanitizeAdminPostHtml(p.text||"")}}/><small>By: {p.createdBy||p.updatedBy||"Admin"}</small></div><div className="cardButtons"><button type="button" onClick={()=>editPost(p)}>✏️ Edit / Colour Change</button><button type="button" onClick={()=>removePost(p)}>🗑️ Delete</button></div></article>)}</div>}


    {tab==="notifications"&&<div className="adminList"><form className="adminBox" onSubmit={sendBroadcastNotification}><h3>🔔 सभी Users को Notification भेजें</h3><p>यह संदेश सभी registered users को जाएगा। App बंद या मोबाइल लॉक होने पर भी push notification पहुँच सकती है, अगर user ने पहले notification permission दी है।</p><textarea className="adminInput pageEditor" rows="6" maxLength={3000} placeholder="अपना संदेश यहाँ लिखें..." value={broadcastText} onChange={e=>setBroadcastText(e.target.value)} required/><small>{broadcastText.length}/3000 characters • {recipientUids.length} recipients</small><button className="primaryAction" disabled={broadcastSending||!broadcastText.trim()}>{broadcastSending?"भेज रहे हैं...":"📨 सभी को Notification भेजें"}</button></form><div className="adminBox" style={{marginTop:14}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}><h3>🛠️ Push Notification Error Logs</h3><button type="button" className="backAction" onClick={loadPushLogs} disabled={pushLogsLoading}>{pushLogsLoading?"Loading...":"↻ Logs Refresh karein"}</button><button type="button" className="backAction" style={{color:"#b42318"}} onClick={deletePushLogs} disabled={pushLogsDeleting||pushLogsLoading}>{pushLogsDeleting?"Deleting...":"🗑️ Purane Logs Delete karein"}</button></div>
      <p>Yahan recent 50 push attempts ka result aur Firebase error code dikhega. Device token ya private mobile number yahan nahi dikhaya jayega.</p>
      {pushLogsError&&<div className="errorBox">{pushLogsError}</div>}
      {!pushLogsLoading&&!pushLogsError&&!pushLogs.length&&<p>Abhi koi push log save nahi hua. Naya notification bhejne ke baad yahan result dikhega.</p>}
      {pushLogs.map(log=><article className="userAdminCard" key={log.id}>
        <b>{log.failureCount>0?"❌ Push failed":"✅ Push result"}</b>
        <p style={{margin:"6px 0"}}>Date: {log.createdAt?new Date(log.createdAt).toLocaleString("en-IN"):"—"} · Sent: {log.sent||0} · Failed: {log.failureCount||0} · Devices: {log.registeredDevices||0} · Users: {log.recipients||0} · Invalid tokens removed: {log.invalidTokensRemoved||0}</p>
        {Array.isArray(log.errors)&&log.errors.map((item,i)=><p key={i} style={{overflowWrap:"anywhere",margin:"4px 0"}}><b>{item.code||"unknown"}</b>: {item.message||"No error message"}</p>)}
      </article>)}
    </div>
    </div>}

    {tab==="faqs"&&<div className="adminList"><form className="adminBox" onSubmit={saveFaq}><h3>❓ FAQ {editingFaqId?"Edit karein":"Naya sawal-jawab jodein"}</h3><p>Customer Chat mein ye sawal dikhai denge. Customer sawal par click karega to jawab khul jayega.</p><label>सवाल / Question<input className="adminInput" maxLength={300} value={faqQuestion} onChange={e=>setFaqQuestion(e.target.value)} placeholder="Jaise: Registration kaise karein?" required/></label><label>जवाब / Answer<textarea className="adminInput" rows="4" maxLength={2000} value={faqAnswer} onChange={e=>setFaqAnswer(e.target.value)} placeholder="Is sawal ka jawab likhein..." required/></label><div style={{display:"flex",gap:10,flexWrap:"wrap"}}><button className="primaryAction" disabled={saving}>{saving?"Saving...":editingFaqId?"💾 FAQ Update karein":"➕ FAQ Add karein"}</button>{editingFaqId&&<button type="button" className="backAction" style={{marginTop:0}} onClick={()=>{setEditingFaqId("");setFaqQuestion("");setFaqAnswer("")}}>Cancel</button>}</div></form><div className="listHead"><h3>Sabhi FAQ ({faqs.length})</h3><span>Admin control</span></div>{faqs.map((f,i)=><article className="userAdminCard" key={f.id}><b>{i+1}. {f.question}</b><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{f.answer}</p><div className="cardButtons"><button type="button" onClick={()=>editFaq(f)}>✏️ Edit</button><button type="button" onClick={()=>removeFaq(f)}>🗑️ Delete</button></div></article>)}{!faqs.length&&<p>Abhi FAQ add nahi kiye gaye hain.</p>}</div>}
    {tab==="settings"&&<><form className="adminBox" onSubmit={savePages}><h3>📄 Website Pages</h3><p>About, Contact, Privacy Policy aur Terms & Conditions ka text yahin se likhein/update karein.</p><label>About<textarea className="adminInput pageEditor" rows="7" value={pages.about} onChange={e=>setPages({...pages,about:e.target.value})}/></label><label>Contact<textarea className="adminInput pageEditor" rows="7" value={pages.contact} onChange={e=>setPages({...pages,contact:e.target.value})}/></label><label>Privacy Policy<textarea className="adminInput pageEditor" rows="9" value={pages.privacy} onChange={e=>setPages({...pages,privacy:e.target.value})}/></label><label>Terms & Conditions<textarea className="adminInput pageEditor" rows="9" value={pages.terms} onChange={e=>setPages({...pages,terms:e.target.value})}/></label><button className="primaryAction">💾 Website Pages Save →</button></form><form className="adminBox" onSubmit={savePayment}><h3>💳 UPI Payment Settings</h3><input className="adminInput" placeholder="UPI ID" value={upi} onChange={e=>setUpi(e.target.value)}/><label className="uploadBox">QR Image<input type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];if(f){setQrFile(f);setQrPreview(URL.createObjectURL(f))}}}/></label>{qrPreview&&<div className="uploadPreview"><img src={qrPreview} alt="QR"/></div>}<button className="primaryAction">💾 Payment Save →</button></form><form className="adminBox" onSubmit={saveBranding}><h3>💍 Logo / App Icon</h3><p>Admin yahin se website logo aur App icon dono upload/change kar sakta hai.</p><label className="uploadBox">🌐 Website Logo<input type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];if(f){setLogoFile(f);setLogoPreview(URL.createObjectURL(f))}}}/><small>Header mein dikhne wala logo. Image automatically compress hogi.</small></label>{logoPreview&&<div className="uploadPreview"><img src={logoPreview} alt="Website logo"/></div>}<label className="uploadBox">📲 App Logo / Icon<input type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];if(f){setAppLogoFile(f);setAppLogoPreview(URL.createObjectURL(f))}}}/><small>Install screen aur app branding ke liye icon. Square image best rahegi.</small></label>{appLogoPreview&&<div className="uploadPreview"><img src={appLogoPreview} alt="App logo"/></div>}<label className="uploadBox">🖥️ App Opening Image / Splash<input type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];if(f){setSplashFile(f);setSplashPreview(URL.createObjectURL(f))}}}/><small>Kisi bhi size ya ratio ki image upload karein. System use automatically full-screen 1080×1920 format me resize aur compress karega.</small></label>{splashPreview&&<div className="uploadPreview"><img src={splashPreview} alt="App opening image"/></div>}<button className="primaryAction">💾 Logo & Opening Image Save →</button></form><form className="adminBox" onSubmit={saveAppearance}><h3>🖼️ Website Appearance</h3><label className="uploadBox">Wallpaper / Background<input type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];if(f){setWallFile(f);setWallPreview(URL.createObjectURL(f))}}}/><small>Image automatically compress hogi.</small></label>{wallPreview&&<div className="uploadPreview"><img src={wallPreview} alt="Website wallpaper"/></div>}<div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
  <button className="primaryAction" style={{flex:"1 1 220px"}}>💾 Appearance Save →</button>
  {wallPreview&&<button type="button" className="backAction" style={{flex:"1 1 180px",marginTop:0,color:"#b42318",background:"#fff1f2"}} onClick={deleteAppearance}>❌ Delete Wallpaper</button>}
</div></form><form className="adminBox" onSubmit={saveSocial}><h3>📲 Social Links</h3><input className="adminInput" placeholder="WhatsApp" value={social.whatsapp} onChange={e=>setSocial({...social,whatsapp:e.target.value})}/><input className="adminInput" placeholder="Facebook" value={social.facebook} onChange={e=>setSocial({...social,facebook:e.target.value})}/><input className="adminInput" placeholder="Instagram" value={social.instagram} onChange={e=>setSocial({...social,instagram:e.target.value})}/><button className="primaryAction">💾 Social Save →</button></form></>}
    </div>
    {showScrollTop&&<button type="button" className="adminScrollTop" aria-label="Page ke upar jayein" title="Upar jayein" onClick={()=>window.scrollTo({top:0,behavior:"smooth"})}>↑</button>}
  </section></main>;
}
