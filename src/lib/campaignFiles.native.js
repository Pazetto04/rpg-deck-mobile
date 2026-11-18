import { File, Paths } from 'expo-file-system';
export async function readCampaignFile(asset) { const file=new File(asset.uri); if(file.size>25*1024*1024)throw Error('O arquivo deve ter até 25 MB.'); return file.arrayBuffer(); }
export async function openCampaignFile(url, document) {
 const extension = document.filename.split('.').pop().toLowerCase();
 const file = await File.downloadFileAsync(url,new File(Paths.cache, `campaign-${document.id}-${Date.now()}.${extension}`));
 if (!(await file.canPreview({mimeType:document.mime_type}))) throw Error('Nenhum visualizador disponível para este formato no aparelho.');
 await file.preview({title:document.title,mimeType:document.mime_type});
}

