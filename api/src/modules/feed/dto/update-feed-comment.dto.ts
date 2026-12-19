import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class UpdateFeedCommentDto {
  @IsString({ message: 'Nội dung bình luận phải là chuỗi ký tự.' })
  @IsNotEmpty({ message: 'Nội dung bình luận không được để trống.' })
  @Matches(/\S/, {
    message: 'Nội dung bình luận không được chỉ chứa khoảng trắng.',
  })
  content: string;
}
