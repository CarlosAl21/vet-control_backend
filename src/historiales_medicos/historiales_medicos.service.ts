import { Injectable, ForbiddenException, NotFoundException, InternalServerErrorException } from '@nestjs/common';
import { Requester, userAccess } from 'src/auth/user-access';
import { CreateHistorialesMedicoDto } from './dto/create-historiales_medico.dto';
import { UpdateHistorialesMedicoDto } from './dto/update-historiales_medico.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { HistorialesMedico } from './entities/historiales_medico.entity';
import { Equal, Repository } from 'typeorm';
import { FotosHistorial } from 'src/fotos_historial/entities/fotos_historial.entity';
import { CloudinaryService } from 'src/cloudinary/cloudinary.service';
import { Mascota } from 'src/mascotas/entities/mascota.entity';
import { Empresa } from 'src/empresas/entities/empresa.entity';

@Injectable()
export class HistorialesMedicosService {
  constructor(
    @InjectRepository(HistorialesMedico)
    private readonly historialesMedicoRepository: Repository<HistorialesMedico>,
    @InjectRepository(FotosHistorial)
    private readonly fotosHistorialRepository: Repository<FotosHistorial>,
    private readonly cloudinaryService: CloudinaryService,
    @InjectRepository(Mascota)
    private readonly mascotaRepository: Repository<Mascota>,
  ) {
    console.log('Servicios de historiales medicos inicializados');
  }
  async create(
    createHistorialesMedicoDto: CreateHistorialesMedicoDto,
    empresaId: string | null,
    files?: Array<Express.Multer.File>,
  ) {
    if (!empresaId) {
      throw new ForbiddenException('El usuario no pertenece a ninguna empresa');
    }
    try {
      const { id_mascota, id_empresa: _ignored, ...rest } = createHistorialesMedicoDto as CreateHistorialesMedicoDto & {
        id_empresa?: unknown;
      };
      const mascota = await this.findMascota(id_mascota, empresaId);

      const nuevoHistorial = this.historialesMedicoRepository.create({
        ...rest,
        id_mascota: mascota,
        id_empresa: { id_empresa: empresaId } as Empresa,
      });
      const historialGuardado = await this.historialesMedicoRepository.save(nuevoHistorial);

      // Si hay archivos, subirlos a Cloudinary y crear los registros de fotos
      if (files && files.length > 0) {
        const uploadPromises = files.map(file => this.cloudinaryService.upload(file));
        const uploadResults = await Promise.all(uploadPromises);

        const fotosPromises = uploadResults.map(result =>
          this.fotosHistorialRepository.save({
            url: result.secure_url,
            public_id: result.public_id,
            historial: historialGuardado, // Relación con el historial médico
          })
        );
        await Promise.all(fotosPromises);
      }

      return historialGuardado;
    } catch (error) {
      console.error('Error al crear el historial medico:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al crear el historial medico');
    }
  }

  findAll(empresaId: string) {
    return this.historialesMedicoRepository.find({
      where: { id_empresa: Equal(empresaId) },
      relations: ['id_mascota'],
    });
  }

  async findOne(id: string, empresaId: string | null) {
    try {
      const historialMedico = await this.historialesMedicoRepository.findOne({
        where: { id_historial: id, id_empresa: Equal(empresaId) },
        relations: ['id_mascota'],
      });
      if (!historialMedico) {
        throw new NotFoundException('Historial medico no encontrado');
      }
      return historialMedico;
    } catch (error) {
      console.error('Error al buscar el historial medico:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al buscar el historial medico');
    }
  }

  async update(id: string, updateHistorialesMedicoDto: UpdateHistorialesMedicoDto, empresaId: string | null) {
    try {
      const historialMedico = await this.historialesMedicoRepository.findOne({
        where: { id_historial: id, id_empresa: Equal(empresaId) },
      });
      if (!historialMedico) {
        throw new NotFoundException('Historial medico no encontrado');
      }
      const { id_mascota, id_empresa: _ignored, ...rest } = updateHistorialesMedicoDto as UpdateHistorialesMedicoDto & {
        id_empresa?: unknown;
      };
      this.historialesMedicoRepository.merge(historialMedico, rest);
      if (id_mascota) {
        historialMedico.id_mascota = await this.findMascota(id_mascota, empresaId as string);
      }
      return await this.historialesMedicoRepository.save(historialMedico);
    } catch (error) {
      console.error('Error al actualizar el historial medico:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al actualizar el historial medico');
    }
  }

  async remove(id: string, empresaId: string | null) {
    try {
      const historialMedico = await this.historialesMedicoRepository.findOne({
        where: { id_historial: id, id_empresa: Equal(empresaId) },
      });
      if (!historialMedico) {
        throw new NotFoundException('Historial medico no encontrado');
      }
      return await this.historialesMedicoRepository.remove(historialMedico);
    } catch (error) {
      console.error('Error al eliminar el historial medico:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al eliminar el historial medico');
    }
  }

  async FindByMascotaId(mascotaId: string, requester: Requester) {
    try {
      const mascota = await this.mascotaRepository.findOne({
        where: { id_mascota: mascotaId },
        relations: ['id_usuario'],
      });
      if (!mascota) {
        throw new NotFoundException('Mascota no encontrada');
      }
      const ownerId = mascota.id_usuario?.id_usuario;
      const access = ownerId ? userAccess(requester, ownerId) : null;
      if (!access) {
        throw new NotFoundException('Mascota no encontrada');
      }
      const historiales = await this.historialesMedicoRepository.find({
        where: {
          id_mascota: Equal(mascotaId),
          ...(access === 'staff' ? { id_empresa: Equal(requester.empresaId) } : {}),
        },
        relations: ['fotos_historial', 'detalle_historial'],
      });
      if (historiales.length === 0) {
        throw new NotFoundException('No se encontraron historiales para esta mascota');
      }
      return historiales;
    } catch (error) {
      console.error('Error al buscar historiales por ID de mascota:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al buscar historiales por ID de mascota');
    }
  }

  private async findMascota(id_mascota: string, empresaId: string): Promise<Mascota> {
    const mascota = await this.mascotaRepository
      .createQueryBuilder('mascota')
      .innerJoin('mascota.id_usuario', 'usuario')
      .innerJoin('usuario.clientes', 'cliente', 'cliente.id_empresa = :empresaId', { empresaId })
      .where('mascota.id_mascota = :id', { id: id_mascota })
      .getOne();
    if (!mascota) {
      throw new NotFoundException('Mascota no encontrada');
    }
    return mascota;
  }
}
