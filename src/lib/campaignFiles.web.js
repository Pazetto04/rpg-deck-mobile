export async function readCampaignFile(asset) {
 if(asset.file){if(asset.file.size>25*1024*1024)throw Error('O arquivo deve ter até 25 MB.');return asset.file.arrayBuffer();}
 return (await fetch(asset.uri)).arrayBuffer();
}
export async function openCampaignFile(url) {
 const opened=window.open(url,'_blank','noopener,noreferrer');
 // Browser opening is initiated by the document button, before awaiting its URL (see screen).
 return opened;
}

