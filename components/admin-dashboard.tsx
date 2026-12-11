"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BadgeCheck, CalendarDays, FileText, FolderKanban, Images, Inbox, LayoutDashboard, Package, PanelsTopLeft, Search, Settings, ShieldCheck, Sparkles, Trash2, Users } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { apiError } from "@/lib/api-error";
import AdminResources from "@/components/admin-resources";
import AdminHeroBanners from "@/components/admin-hero-banners";
import AdminLogManagement from "@/components/admin-log-management";
import AdminAiCreatives from "@/components/admin-ai-creatives";
import AdminTeamManagement from "@/components/admin-team-management";
import AdminProducts from "@/components/admin-products";
import AdminEvents from "@/components/admin-events";
import AdminGallery from "@/components/admin-gallery";
import AdminSiteCms from "@/components/admin-site-cms";
import AdminReportSettings from "@/components/admin-report-settings";
import AdminRfq from "@/components/admin-rfq";
import AdminCertifications from "@/components/admin-certifications";
import { AdminConfirmDialog, AdminDataTable, AdminPageHeader, AdminSidebar, AdminStatCard, AdminStatusBadge, AdminTopbar, type AdminNavItem } from "@/components/admin-ui";

type Inquiry = { id:string; kind:string; name:string; company:string; email:string; phone:string; product:string; capacity:string; location:string; message:string; details:Record<string,unknown>; status:string; created_at:string; updated_at:string };
type ProductSummary = { id?:string; slug:string; name:string; status?:string; published?:boolean; updated_at?:string };
type EventSummary = { id:string; title:string; published:boolean; status:string; event_date?:string; eventDate?:string; updated_at?:string };
type Overview = { products:ProductSummary[]; gallery:number; events:EventSummary[]; team:number; resources:number };
type Tab = "dashboard"|"rfq"|"inquiries"|"site"|"homepage"|"products"|"certifications"|"gallery"|"events"|"team"|"resources"|"marketing"|"settings";

const statuses=["new","contacted","qualified","closed"];
const navItems:AdminNavItem<Tab>[]=[
  {id:"dashboard",label:"Dashboard",icon:LayoutDashboard},
  {id:"rfq",label:"RFQ & Leads",icon:BadgeCheck},
  {id:"inquiries",label:"All Enquiries",icon:Inbox},
  {id:"site",label:"Website Content",icon:PanelsTopLeft},
  {id:"homepage",label:"Homepage & Hero",icon:FolderKanban},
  {id:"products",label:"Products",icon:Package},
  {id:"certifications",label:"Certifications",icon:ShieldCheck},
  {id:"gallery",label:"Gallery",icon:Images},
  {id:"events",label:"Events",icon:CalendarDays},
  {id:"team",label:"Team Members",icon:Users},
  {id:"resources",label:"Resources",icon:FileText},
  {id:"marketing",label:"AI Creative Studio",icon:Sparkles},
  {id:"settings",label:"Settings",icon:Settings},
];
const titleFor=(tab:Tab)=>navItems.find(item=>item.id===tab)?.label||"Dashboard";
/* The Weekly Business Activity Report is temporarily hidden from the client.
   The component and its backend remain intact: set this flag to true and
   WEEKLY_REPORT_ENABLED=true on the backend to restore the feature. */
const weeklyReportSettingsEnabled=false;
const dateText=(value?:string)=>value?new Date(value).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):"—";

type FeedKey="inquiries"|"products"|"gallery"|"events"|"team"|"resources";
type DashboardFeed={inquiries?:Inquiry[];products?:ProductSummary[];images?:unknown[];events?:EventSummary[];members?:unknown[];resources?:unknown[]};
const DASHBOARD_FEEDS:{key:FeedKey;label:string;path:string}[]=[
  {key:"inquiries",label:"Enquiries",path:"/api/admin/inquiries"},
  {key:"products",label:"Products",path:"/api/admin/products"},
  {key:"gallery",label:"Gallery images",path:"/api/admin/gallery"},
  {key:"events",label:"Events",path:"/api/admin/events"},
  {key:"team",label:"Team members",path:"/api/admin/team"},
  {key:"resources",label:"Resources",path:"/api/admin/resources"},
];

export default function AdminDashboard({adminName}:{adminName:string}){
  const [tab,setTab]=useState<Tab>("dashboard"),[collapsed,setCollapsed]=useState(false),[mobileOpen,setMobileOpen]=useState(false);
  const [inquiries,setInquiries]=useState<Inquiry[]>([]),[overview,setOverview]=useState<Overview>({products:[],gallery:0,events:[],team:0,resources:0});
  const [query,setQuery]=useState(""),[source,setSource]=useState(""),[statusFilter,setStatusFilter]=useState(""),[dateFilter,setDateFilter]=useState(""),[sort,setSort]=useState<"newest"|"oldest">("newest");
  const [page,setPage]=useState(1),[loading,setLoading]=useState(true),[notice,setNotice]=useState(""),[error,setError]=useState("");
  const [selected,setSelected]=useState<Inquiry|null>(null),[deleteTarget,setDeleteTarget]=useState<Inquiry|null>(null),[deleting,setDeleting]=useState(false);

  /* One unreachable feed used to reject the whole Promise.all and replace the
     dashboard with a single error banner. Load each feed independently so the
     panels that did respond still render, and name the ones that failed. */
  const load=useCallback(async()=>{setLoading(true);setError("");try{
    const settled=await Promise.allSettled(DASHBOARD_FEEDS.map(async feed=>{const response=await adminFetch(feed.path);if(!response.ok)throw await apiError(response,`${feed.label} could not be loaded`);return{key:feed.key,payload:await response.json() as DashboardFeed}}));
    const payloads:Partial<Record<FeedKey,DashboardFeed>>={},failures:string[]=[];
    for(const entry of settled){if(entry.status==="fulfilled")payloads[entry.value.key]=entry.value.payload;else failures.push(entry.reason instanceof Error?entry.reason.message:String(entry.reason))}
    setInquiries(payloads.inquiries?.inquiries||[]);
    setOverview({products:payloads.products?.products||[],gallery:(payloads.gallery?.images||[]).length,events:payloads.events?.events||[],team:(payloads.team?.members||[]).length,resources:(payloads.resources?.resources||[]).length});
    if(failures.length)setError(`Some dashboard data could not be loaded. ${failures.join(" ")}`);
  }catch(cause){setError(cause instanceof Error?cause.message:"Dashboard data could not be loaded.")}finally{setLoading(false)}},[]);
  useEffect(()=>{const timer=window.setTimeout(()=>void load(),0);return()=>window.clearTimeout(timer)},[load]);

  const filtered=useMemo(()=>{const needle=query.trim().toLowerCase();return inquiries.filter(item=>{const matchesText=!needle||`${item.name} ${item.company} ${item.email} ${item.phone} ${item.product} ${item.location}`.toLowerCase().includes(needle),itemSource=item.kind==="quote"?"quote":"contact",matchesDate=!dateFilter||String(item.created_at||"").slice(0,10)===dateFilter;return matchesText&&(!source||itemSource===source)&&(!statusFilter||item.status===statusFilter)&&matchesDate}).sort((a,b)=>(sort==="newest"?-1:1)*(new Date(a.created_at).getTime()-new Date(b.created_at).getTime()))},[inquiries,query,source,statusFilter,dateFilter,sort]);
  const pageSize=10,totalPages=Math.max(1,Math.ceil(filtered.length/pageSize)),pageItems=filtered.slice((page-1)*pageSize,page*pageSize);

  async function updateStatus(id:string,status:string){const response=await adminFetch("/api/admin/inquiries",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,status})});if(!response.ok){setError((await apiError(response,"Enquiry status could not be updated")).message);return}setInquiries(current=>current.map(item=>item.id===id?{...item,status,updated_at:new Date().toISOString()}:item));setSelected(current=>current?.id===id?{...current,status}:current);setNotice("Enquiry status updated successfully.")}
  async function removeInquiry(){if(!deleteTarget||deleting)return;setDeleting(true);const response=await adminFetch(`/api/admin/inquiries?id=${encodeURIComponent(deleteTarget.id)}`,{method:"DELETE"});if(response.ok){setInquiries(current=>current.filter(item=>item.id!==deleteTarget.id));setNotice("Enquiry deleted.");setDeleteTarget(null)}else setError((await apiError(response,"Enquiry could not be deleted")).message);setDeleting(false)}

  const publishedProducts=overview.products.filter(item=>item.published||item.status==="published").length,publishedEvents=overview.events.filter(item=>item.published).length,newEnquiries=inquiries.filter(item=>item.status==="new").length;

  const dashboard=<><AdminPageHeader title="Dashboard" description="A live overview of Solarious website content, customer enquiries and publishing activity."/><section className="enterprise-stats-grid"><AdminStatCard label="Total products" value={overview.products.length} icon={Package} detail={`${publishedProducts} published`}/><AdminStatCard label="Gallery images" value={overview.gallery} icon={Images} tone="green" detail="Managed media"/><AdminStatCard label="Published events" value={publishedEvents} icon={CalendarDays} tone="orange" detail={`${overview.events.length} total`}/><AdminStatCard label="Team members" value={overview.team} icon={Users} tone="green" detail="Active profiles"/><AdminStatCard label="New enquiries" value={newEnquiries} icon={Inbox} tone={newEnquiries?"red":"blue"} detail={`${inquiries.length} total`}/><AdminStatCard label="Published resources" value={overview.resources} icon={FileText} tone="orange" detail="Documents & certificates"/></section><div className="enterprise-dashboard-grid"><section className="enterprise-card admin-recent-card"><header><div><h2>Recent enquiries</h2><p>Latest customer requests from Contact and Quote.</p></div><button onClick={()=>setTab("inquiries")}>View all</button></header>{inquiries.slice(0,5).map(item=><button className="admin-recent-row" key={item.id} onClick={()=>setSelected(item)}><span className={`source-mark ${item.kind==="quote"?"quote":"contact"}`}>{item.kind==="quote"?"Q":"C"}</span><span><strong>{item.name}</strong><small>{item.product||item.message||"General enquiry"}</small></span><AdminStatusBadge status={item.status}/><time>{dateText(item.created_at)}</time></button>)}{!inquiries.length&&<div className="admin-empty">No enquiries have been received yet.</div>}</section><section className="enterprise-card admin-quick-actions"><header><div><h2>Quick actions</h2><p>Open frequently used management tools.</p></div></header><div><button onClick={()=>setTab("products")}><Package/><span><strong>Add or edit products</strong><small>Manage specifications and publishing</small></span></button><button onClick={()=>setTab("gallery")}><Images/><span><strong>Upload gallery images</strong><small>Crop, order and publish media</small></span></button><button onClick={()=>setTab("events")}><CalendarDays/><span><strong>Manage events</strong><small>Update dates, covers and status</small></span></button><button onClick={()=>setTab("marketing")}><Sparkles/><span><strong>Create campaign artwork</strong><small>Marketing and festival AI studio</small></span></button></div></section><section className="enterprise-card admin-publishing-card"><header><div><h2>Publishing status</h2><p>Current visibility across managed content.</p></div></header><dl><div><dt>Products</dt><dd><strong>{publishedProducts}</strong> published <span>{overview.products.length-publishedProducts} draft</span></dd></div><div><dt>Events</dt><dd><strong>{publishedEvents}</strong> published <span>{overview.events.length-publishedEvents} private</span></dd></div><div><dt>Enquiries</dt><dd><strong>{newEnquiries}</strong> awaiting review <span>{inquiries.length-newEnquiries} processed</span></dd></div></dl></section><section className="enterprise-card admin-latest-events"><header><div><h2>Latest events</h2><p>Most recently managed event records.</p></div><button onClick={()=>setTab("events")}>Manage</button></header>{overview.events.slice(0,4).map(event=><div key={event.id}><span><CalendarDays/></span><div><strong>{event.title}</strong><small>{dateText(event.event_date||event.eventDate)}</small></div><AdminStatusBadge status={event.published?"published":event.status||"draft"}/></div>)}{!overview.events.length&&<div className="admin-empty">No events have been added yet.</div>}</section></div></>;

  const enquiryList=<><AdminPageHeader title="All Enquiries" description="Search, review and update Contact and Quote submissions stored in the shared enquiry database."/><section className="enterprise-card admin-enquiry-card"><div className="enterprise-filterbar"><label className="enterprise-search"><Search/><input value={query} onChange={event=>{setQuery(event.target.value);setPage(1)}} placeholder="Search name, mobile, email or requirement" aria-label="Search enquiries"/></label><select value={source} onChange={event=>{setSource(event.target.value);setPage(1)}} aria-label="Filter by source"><option value="">All sources</option><option value="contact">Contact</option><option value="quote">Quote</option></select><select value={statusFilter} onChange={event=>{setStatusFilter(event.target.value);setPage(1)}} aria-label="Filter by status"><option value="">All statuses</option>{statuses.map(value=><option key={value}>{value}</option>)}</select><input type="date" value={dateFilter} onChange={event=>{setDateFilter(event.target.value);setPage(1)}} aria-label="Filter by date"/><select value={sort} onChange={event=>{setSort(event.target.value as "newest"|"oldest");setPage(1)}} aria-label="Sort enquiries"><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></div><AdminDataTable label="Customer enquiries"><table className="enterprise-data-table"><thead><tr><th>Name</th><th>Mobile & email</th><th>Source</th><th>Requirement</th><th>Received</th><th>Status</th><th>Actions</th></tr></thead><tbody>{pageItems.map(item=><tr key={item.id}><td><strong>{item.name}</strong><small>{item.company||"Individual customer"}</small></td><td><a href={`tel:${item.phone}`}>{item.phone}</a><a href={`mailto:${item.email}`}>{item.email}</a></td><td><span className={`admin-source-badge ${item.kind==="quote"?"quote":"contact"}`}>{item.kind==="quote"?"Quote":"Contact"}</span></td><td><strong>{item.product||"General enquiry"}</strong><small>{[item.capacity,item.location].filter(Boolean).join(" · ")||item.message||"—"}</small></td><td>{dateText(item.created_at)}</td><td><select value={item.status} onChange={event=>void updateStatus(item.id,event.target.value)}>{statuses.map(value=><option key={value}>{value}</option>)}</select></td><td><div className="enterprise-row-actions"><button type="button" onClick={()=>setSelected(item)}>View</button><button type="button" className="danger" onClick={()=>setDeleteTarget(item)} aria-label={`Delete enquiry from ${item.name}`}><Trash2/></button></div></td></tr>)}</tbody></table></AdminDataTable>{!pageItems.length&&<div className="admin-empty"><Inbox/><strong>No enquiries found</strong><p>Adjust the search or filters and try again.</p></div>}<footer className="enterprise-pagination"><span>Showing {filtered.length?((page-1)*pageSize)+1:0}–{Math.min(page*pageSize,filtered.length)} of {filtered.length}</span><div><button disabled={page<=1} onClick={()=>setPage(current=>Math.max(1,current-1))}>Previous</button><span>Page {page} of {totalPages}</span><button disabled={page>=totalPages} onClick={()=>setPage(current=>Math.min(totalPages,current+1))}>Next</button></div></footer></section></>;

  const content=tab==="rfq"?<AdminRfq/>:tab==="certifications"?<AdminCertifications/>:loading?<div className="enterprise-loading"><span/><strong>Loading dashboard data…</strong></div>:tab==="dashboard"?dashboard:tab==="inquiries"?enquiryList:tab==="products"?<AdminProducts/>:tab==="resources"?<AdminResources/>:tab==="site"?<AdminSiteCms/>:tab==="homepage"?<AdminHeroBanners/>:tab==="marketing"?<AdminAiCreatives/>:tab==="events"?<AdminEvents/>:tab==="gallery"?<AdminGallery/>:tab==="team"?<AdminTeamManagement/>:<div className="admin-settings-stack">{weeklyReportSettingsEnabled&&<AdminReportSettings/>}<AdminLogManagement/></div>;

  return <main className={`admin-workspace ${collapsed?"sidebar-collapsed":""}`}><AdminSidebar items={navItems} current={tab} onSelect={setTab} collapsed={collapsed} mobileOpen={mobileOpen} onCollapse={()=>setCollapsed(value=>!value)} onMobileClose={()=>setMobileOpen(false)}/><section className="enterprise-admin-main"><AdminTopbar title={titleFor(tab)} adminName={adminName} onMenu={()=>setMobileOpen(true)} onRefresh={()=>void load()}/><div className="enterprise-admin-content">{notice&&<div className="enterprise-alert success" role="status">{notice}<button onClick={()=>setNotice("")} aria-label="Dismiss">×</button></div>}{error&&<div className="enterprise-alert error" role="alert">{error}<button onClick={()=>setError("")} aria-label="Dismiss">×</button></div>}{content}</div></section>{selected&&<div className="admin-modal-backdrop" onMouseDown={()=>setSelected(null)}><section className="admin-modal enterprise-enquiry-detail" role="dialog" aria-modal="true" aria-labelledby="enquiry-detail-title" onMouseDown={event=>event.stopPropagation()}><header><div><span className={`admin-source-badge ${selected.kind==="quote"?"quote":"contact"}`}>{selected.kind==="quote"?"Quote":"Contact"}</span><h2 id="enquiry-detail-title">{selected.name}</h2><p>Received {dateText(selected.created_at)}</p></div><button onClick={()=>setSelected(null)} aria-label="Close">×</button></header><dl><div><dt>Mobile</dt><dd><a href={`tel:${selected.phone}`}>{selected.phone}</a></dd></div><div><dt>Email</dt><dd><a href={`mailto:${selected.email}`}>{selected.email}</a></dd></div><div><dt>Company</dt><dd>{selected.company||"—"}</dd></div><div><dt>Location</dt><dd>{selected.location||"—"}</dd></div><div><dt>Requirement</dt><dd>{selected.product||"General enquiry"}</dd></div><div><dt>Capacity</dt><dd>{selected.capacity||"—"}</dd></div><div className="full"><dt>Message</dt><dd>{selected.message||"No additional message."}</dd></div></dl><footer><label>Status<select value={selected.status} onChange={event=>void updateStatus(selected.id,event.target.value)}>{statuses.map(value=><option key={value}>{value}</option>)}</select></label><button className="button button-ghost" onClick={()=>setSelected(null)}>Close</button></footer></section></div>}<AdminConfirmDialog open={Boolean(deleteTarget)} title="Delete enquiry?" description={`The enquiry from ${deleteTarget?.name||"this customer"} will be permanently removed. This action cannot be undone.`} busy={deleting} onCancel={()=>setDeleteTarget(null)} onConfirm={()=>void removeInquiry()}/></main>;
}
