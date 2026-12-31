import { canonicalSerialize, createPublishedContentReader, HostedContentError, managedAssets, projectHostedSite } from "zudo-composer/hosted-content";
import { hostedAssetObjectKey } from "zudo-composer/hosted-authoring/server";
import project from "../site-project.json" with { type: "json" };
import manifest from "../dist/manifest.json" with { type: "json" };

export const projectId = "zc-example-blog";
export const workspaceId = projectId + "-hosted";
export const providerId = project.providers.content[0].id;
export const plan = {project, componentPack: manifest};
export const identity = {workspaceId, packId: manifest.packId, packVersion: manifest.packVersion,
  rendererId: "demo-blog-pack", rendererVersion: "1", rendererDigest: BUILD_SHA};
export const digest = async value => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",
  typeof value === "string" ? new TextEncoder().encode(value) : value)), b => b.toString(16).padStart(2, "0")).join("");
const invalid = message => { throw new HostedContentError("invalid-value", message); };
export const visible = providers => providers.map(p=>({...p, entries:p.entries.filter(e=>e.lifecycle==="published")}));
const reference = /\/uploaded-assets\/(?:asset-([\w-]+)(?:\/sha256-([a-f0-9]{64}))?|sha256-([a-f0-9]{64})\.\w+)/g;

// A single version per asset, including explicit references in Markdown and the site fallback OG image.
export function pinsFor(providers, catalog, fallback) {
  const candidates = catalog.records.filter(r=>r.document.state==="active").map(({revision, document:d})=>{
    const version=d.versions.find(v=>v.id===d.currentVersionId);
    return {providerId:"asset-files",assetId:d.id,versionId:version.id,checksum:version.checksum,
      url:version.url,label:d.fileName,fileName:d.fileName,byteLength:version.byteLength,mimeType:version.mimeType,
      metadataRevision:revision,headVersionId:version.id};
  });
  const used = new Set(managedAssets(providers,candidates).map(a=>a.assetId));
  const prose = providers.flatMap(p=>p.entries.flatMap(e=>Object.values(e.values).filter(v=>typeof v==="string")));
  for (const text of [fallback,...prose]) {
    for (const [url,id,version] of text.matchAll(reference)) {
      const pin=candidates.find(a=>id ? a.assetId===id && (!version || version===a.versionId) : a.url===url);
      if (!pin) invalid("An image has no approved version.");
      used.add(pin.assetId);
    }
  }
  const pins=candidates.filter(a=>used.has(a.assetId)).sort((a,b)=>a.assetId.localeCompare(b.assetId));
  if (pins.some(p=>!/^image\/(?:png|jpeg|webp|gif|avif)$/.test(p.mimeType))) invalid("Choose an image.");
  return pins;
}

export async function bytes(bucket,pin) {
  const data=await (await bucket.get(hostedAssetObjectKey(pin.checksum)))?.arrayBuffer();
  if (!data || data.byteLength!==pin.byteLength || await digest(data)!==pin.checksum) invalid("Missing or damaged image.");
  return data;
}
export async function projection(providers,pins) {
  const assetLock={schemaVersion:1,providerId:"asset-files",mutationToken:await digest(canonicalSerialize(pins)),pins:pins.map(({label,...pin})=>pin)};
  const result=await projectHostedSite({...plan,assetLock},providers);
  if (result.status!=="ready") invalid(result.diagnostics.slice(0,3).map(d=>d.message).join("\n"));
  return result.routes;
}
export async function definition(pins) { return projectId+"-"+await digest(canonicalSerialize(pins)); }
export async function savePins(bucket,pins) {
  const id=await definition(pins);
  for(const pin of pins) await bytes(bucket,pin);
  await bucket.put("pins/"+id, canonicalSerialize(pins), {onlyIf:{etagDoesNotMatch:"*"}});
  return readPins(bucket,id);
}
export async function readPins(bucket,id) {
  if(!id.startsWith(projectId+"-")) invalid("Wrong site.");
  const pins=await (await bucket.get("pins/"+id))?.json();
  if(!pins || await definition(pins)!==id) invalid("Missing publication manifest.");
  return pins;
}
export async function published(head,pins) {
  return createPublishedContentReader({siteId:projectId,head:async()=>head,assets:pins,digest,
    project:providers=>projection(providers,pins),
    routes:routes=>routes.map(({pathname})=>({path:pathname,routeId:pathname,entries:[]}))}).published();
}
