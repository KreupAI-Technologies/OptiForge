import { IsEmail, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

/** Send a project document to a client / reviewer for approval. */
export class RequestDocumentApprovalDto {
  @IsOptional()
  @IsUUID()
  documentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  documentNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  documentName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  version?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  documentType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  projectName?: string;

  @IsString()
  @MaxLength(255)
  sentToClient: string;

  @IsEmail()
  clientEmail: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  dueDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comments?: string;
}

/** Approve or reject a pending request. Rejection needs a reason. */
export class DecideDocumentApprovalDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  approverName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comments?: string;
}
