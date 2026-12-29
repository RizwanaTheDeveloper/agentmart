import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength, Matches, ValidateIf } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountRole } from '@prisma/client';
import { refreshPattern } from '../../../common/constants/auth.constants.js';

const lowerTrim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim().toLowerCase() : value;
// Mobile numbers are stored as digits only (no +, spaces or dashes), so any way of typing one matches.
const phoneDigits = ({ value }: { value: unknown }) => typeof value === 'string' ? value.replace(/[\s\-().+]/g, '') : value;
const phonePattern = /^[0-9]{10,15}$/;

export class LoginDto {
  @ApiPropertyOptional({ example: 'buyer@example.com', description: 'Email address. Send this or phone.' })
  @Transform(lowerTrim)
  @ValidateIf((input: LoginDto) => !input.phone)
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional({ example: '9876543210', description: 'Mobile number (10–15 digits). Send this or email.' })
  @Transform(phoneDigits)
  @ValidateIf((input: LoginDto) => !input.email)
  @Matches(phonePattern, { message: 'phone must be a valid mobile number' })
  phone?: string;

  @ApiProperty({ minLength: 1, maxLength: 128, format: 'password' })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({ enum: AccountRole, description: 'Selected login workspace. A matching account role is required when provided.' })
  @IsOptional()
  @IsEnum(AccountRole)
  role?: AccountRole;
}

export class RegisterDto {
  @ApiProperty({ minLength: 1, maxLength: 100 })
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: 'buyer@example.com' })
  @Transform(lowerTrim)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: '9876543210', description: 'Mobile number (exactly 10 digits). Required; it can also be used to sign in.' })
  @Transform(phoneDigits)
  @Matches(/^[0-9]{10}$/, { message: 'Enter a 10-digit mobile number' })
  phone!: string;

  @ApiPropertyOptional({ description: 'Firebase ID token from a completed mobile-number OTP. Required when FIREBASE_PROJECT_ID is set on the server.' })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  phoneProof?: string;

  @ApiProperty({ minLength: 10, maxLength: 128, format: 'password' })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({ enum: AccountRole })
  @IsOptional()
  @IsEnum(AccountRole)
  role?: AccountRole;
}

export class UpdatePhoneDto {
  @ApiProperty({ example: '9876543210', description: 'Your 10-digit mobile number.' })
  @Transform(phoneDigits)
  @Matches(/^[6-9][0-9]{9}$/, { message: 'Enter a valid 10-digit mobile number' })
  phone!: string;
  @ApiPropertyOptional({ description: 'Firebase ID token from a completed OTP for this number. Required when FIREBASE_PROJECT_ID is set on the server.' })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  phoneProof?: string;
}

export class RefreshDto {
  @ApiPropertyOptional({ description: 'Native clients send their refresh token here. Web clients use the HttpOnly cookie.' })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  @Matches(refreshPattern)
  refreshToken?: string;
}

export class UserResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'email' }) email!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: AccountRole }) role!: AccountRole;
  @ApiPropertyOptional({ nullable: true, example: '9876543210' }) phone?: string | null;
}

export class SessionResponseDto {
  @ApiProperty({ description: 'Short-lived JWT; send in Authorization: Bearer.' }) accessToken!: string;
  @ApiProperty({ description: 'Access-token expiry as Unix milliseconds.' }) expiresAt!: number;
  @ApiProperty({ type: UserResponseDto }) user!: UserResponseDto;
  @ApiPropertyOptional({ description: 'Native clients only. Browser refresh credentials are in an HttpOnly cookie.' }) refreshToken?: string;
}

export class CurrentUserResponseDto {
  @ApiProperty({ type: UserResponseDto }) user!: UserResponseDto;
}

export class SwitchRoleDto {
  @ApiProperty({ enum: AccountRole }) @IsEnum(AccountRole) role!: AccountRole;
}

export class SessionStatusDto {
  @ApiProperty() @IsUUID() userId!: string;
  @ApiProperty() @IsUUID() sessionId!: string;
}

export class SessionStatusResponseDto {
  @ApiProperty() active!: boolean;
}

export class LogoutResponseDto {
  @ApiProperty({ enum: [true] }) ok!: boolean;
}

export class GoogleLoginDto {
  @ApiProperty({ description: 'Google ID token from Sign in with Google.' })
  @IsString() @MinLength(20) @MaxLength(4096)
  idToken!: string;

  @ApiPropertyOptional({ enum: AccountRole, description: 'Account type for a new account, or the tab used to sign in.' })
  @IsOptional() @IsEnum(AccountRole)
  role?: AccountRole;
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'Firebase ID token from a completed OTP for the mobile number on the account.' })
  @IsString()
  @MinLength(20)
  @MaxLength(4096)
  phoneProof!: string;

  @ApiProperty({ minLength: 10, maxLength: 128, format: 'password', description: 'At least 10 characters, as for a new account.' })
  @IsString()
  @MinLength(10, { message: 'Use a new password of at least 10 characters.' })
  @MaxLength(128, { message: 'Use a new password of at most 128 characters.' })
  newPassword!: string;
}

export class ChangePasswordDto {
  @ApiProperty({ minLength: 1, maxLength: 128, format: 'password', description: 'The password you sign in with now.' })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  currentPassword!: string;

  @ApiProperty({ minLength: 10, maxLength: 128, format: 'password', description: 'At least 10 characters, as for a new account.' })
  @IsString()
  @MinLength(10, { message: 'Use a new password of at least 10 characters.' })
  @MaxLength(128, { message: 'Use a new password of at most 128 characters.' })
  newPassword!: string;
}
