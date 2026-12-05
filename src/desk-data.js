import {PortalData} from './portal-data.js';

const columns={
  classes:'id,name,color,row_version,archived_at',
  assessments:'id,class_id,name,kind,due_date,status,classification_status,topics,row_version,archived_at',
  study_units:'id,class_id,name,row_version,archived_at',
  study_materials:'id,class_id,title,external_url,file_id,file_type,notes,row_version,archived_at',
  study_diagrams:'id,class_id,unit_id,title',
  review_cards:'id,class_id,unit_id,term,prompt,answer,box,last_rating,next_review,row_version,archived_at',
  study_unit_assessments:'id,unit_id,assessment_id,study_units!inner(class_id)'
};

// The adapter lives for one verified actor and one personally owned workspace.
// Cache promises as well as resolved reads so rapid navigation shares the same request.
export class DeskData {
  constructor(client,student,access,active,onAuthRequired){
    this.student=student;
    this.active=active;
    this.cache=new Map();
    this.portal=new PortalData(client,{onAuthRequired});
    this.portal.studentId=student.id;
    this.portal.data={classes:[],materials:[],assessments:[]};
    this.canEdit=this.portal.canEdit=access.can_edit===true;
  }
  assertOpen(){if(!this.active())throw Error('This workspace has closed.');}
  rows(table,classId=''){
    this.assertOpen();
    if(!Object.hasOwn(columns,table))throw Error('Unknown collection.');
    const key=table+'/'+classId;
    if(this.cache.has(key))return this.cache.get(key);
    const pending=this.readPages(table,classId).catch(e=>{
      if(this.cache.get(key)===pending)this.cache.delete(key);
      throw e;
    });
    this.cache.set(key,pending);
    return pending;
  }
  async readPages(table,classId){
    const rows=[];
    for(;;){
      this.assertOpen();
      let query=this.portal.client.from(table).select(columns[table]).eq('student_id',this.student.id);
      if(classId)query=query.eq(table==='study_unit_assessments'?'study_units.class_id':'class_id',classId);
      if(table!=='study_unit_assessments')query=query.is('archived_at',null);
      if(rows.length)query=query.gt('id',rows.at(-1).id);
      const page=await this.portal.result(query.order('id').limit(200));
      this.assertOpen();
      rows.push(...page);
      if(page.length<200)return rows;
    }
  }
  invalidate(...tables){
    for(const key of this.cache.keys())if(tables.includes(key.split('/')[0]))this.cache.delete(key);
  }
  async save(job){
    this.assertOpen();
    if(!this.canEdit)throw Error('This workspace is read-only.');
    const result=await this.portal.rpc(job.rpc,job.args);
    this.assertOpen();
    if(result?.ok===false||result?.deleted)throw Error('This item has changed. Reopen it to see its current version.');
    this.invalidate(job.table,...(job.table==='study_units'?['review_cards','study_unit_assessments']:[]));
    return result;
  }
  mutation(table,row,values,{archive=false}={}){
    if(!['classes','assessments','study_units','study_materials','review_cards'].includes(table))throw Error('Unsupported change.');
    const id=row?.id||crypto.randomUUID(),key=crypto.randomUUID();
    if(!row&&table==='review_cards'&&values.unit_id)
      return {table,rpc:'import_study_items',args:{p_unit_id:values.unit_id,p_items:[{term:values.term,answer:values.answer}],p_request_key:key}};
    if(archive&&table==='study_materials'&&row.file_id)
      return {table,rpc:'archive_file',args:{p_file_id:row.file_id,p_restore:false,p_request_key:key}};
    if(archive&&['study_units','review_cards'].includes(table))
      return {table,rpc:'manage_study_record',args:{p_table:table,p_record_id:id,p_action:'archive',p_expected_version:row.row_version,p_request_key:key}};
    return {table,rpc:'save_record',args:{p_table:table,p_student_id:this.student.id,p_record_id:id,p_values:archive?{archived_at:new Date().toISOString()}:values,p_expected_version:row?.row_version??null,p_request_key:key}};
  }
  async fileUrl(material){
    this.assertOpen();
    if(!material.file_id){
      const url=new URL(material.external_url);
      if(url.protocol!=='https:')throw Error('This material has an invalid link.');
      return url.href;
    }
    const file=await this.portal.result(this.portal.client.from('files').select('storage_path,original_name').eq('student_id',this.student.id).eq('id',material.file_id).eq('state','ready').is('archived_at',null).single());
    this.assertOpen();
    const {data,error}=await this.portal.client.storage.from('student-files').createSignedUrl(file.storage_path,60,{download:file.original_name});
    this.assertOpen();
    if(error)throw Error('Could not prepare your private download. Try again.');
    return data.signedUrl;
  }
}
