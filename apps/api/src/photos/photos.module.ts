import { Module } from '@nestjs/common'
import { PhotosController, PublicPhotosController } from './photos.controller'
import { PhotosService } from './photos.service'

@Module({ controllers: [PhotosController, PublicPhotosController], providers: [PhotosService] })
export class PhotosModule {}
