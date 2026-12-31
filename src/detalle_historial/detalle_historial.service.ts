import { getErrorMessage } from 'src/common/error-message';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateDetalleHistorialDto } from './dto/create-detalle_historial.dto';
import { UpdateDetalleHistorialDto } from './dto/update-detalle_historial.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { DetalleHistorial } from './entities/detalle_historial.entity';
import { Equal, Repository } from 'typeorm';
import { HistorialesMedico } from 'src/historiales_medicos/entities/historiales_medico.entity';
import { Servicio } from 'src/servicios/entities/servicio.entity';
import { Usuario } from 'src/usuarios/entities/usuario.entity';

@Injectable()
export class DetalleHistorialService {
  constructor(
    @InjectRepository(DetalleHistorial)
    private readonly detalleHistorialRepository: Repository<DetalleHistorial>,
    @InjectRepository(HistorialesMedico)
    private readonly historialRepository: Repository<HistorialesMedico>,
    @InjectRepository(Servicio)
    private readonly servicioRepository: Repository<Servicio>,
    @InjectRepository(Usuario)
    private readonly usuarioRepository: Repository<Usuario>,
  ) {}

  async create(createDetalleHistorialDto: CreateDetalleHistorialDto, empresaId: string | null) {
    if (!empresaId) {
      throw new ForbiddenException('El usuario no pertenece a ninguna empresa');
    }
    try {
      const historialId = this.relationId(createDetalleHistorialDto.id_historial, 'id_historial');
      const historial = await this.findHistorial(historialId, empresaId);

      const servicioId = this.relationId(createDetalleHistorialDto.id_servicio, 'id_servicio');
      const servicio = await this.findServicio(servicioId, empresaId);

      const veterinarioId = this.relationId(createDetalleHistorialDto.id_veterinario, 'id_usuario');
      const veterinario = await this.findVeterinario(veterinarioId, empresaId);

      const detalleData = {
        ...createDetalleHistorialDto,
        id_historial: historial,
        id_servicio: servicio,
        id_veterinario: veterinario,
      };

      const detalleHistorial = this.detalleHistorialRepository.create(detalleData);

      return await this.detalleHistorialRepository.save(detalleHistorial);
    } catch (error) {
      console.error('Error creating detalleHistorial:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new Error('Error al crear el detalle: ' + getErrorMessage(error));
    }
  }

  findAll(empresaId: string | null) {
    return this.scopedQuery(empresaId).getMany();
  }

  async findOne(id: string, empresaId: string | null) {
    try {
      return await this.findScoped(id, empresaId);
    } catch (error) {
      console.error('Error finding detalleHistorial:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new Error('Error al encontrar el detalle con el id: ' + id + ': ' + getErrorMessage(error));
    }
  }

  async update(id: string, updateDetalleHistorialDto: UpdateDetalleHistorialDto, empresaId: string | null) {
    try {
      const detalleHistorial = await this.findScoped(id, empresaId);
      const { id_historial, id_servicio, id_veterinario, ...rest } = updateDetalleHistorialDto;
      const detalleUpdated = this.detalleHistorialRepository.merge(detalleHistorial, rest);
      if (id_historial) {
        detalleUpdated.id_historial = await this.findHistorial(
          this.relationId(id_historial, 'id_historial'),
          empresaId as string,
        );
      }
      if (id_servicio) {
        detalleUpdated.id_servicio = await this.findServicio(
          this.relationId(id_servicio, 'id_servicio'),
          empresaId as string,
        );
      }
      if (id_veterinario) {
        detalleUpdated.id_veterinario = await this.findVeterinario(
          this.relationId(id_veterinario, 'id_usuario'),
          empresaId as string,
        );
      }
      return await this.detalleHistorialRepository.save(detalleUpdated);
    } catch (error) {
      console.error('Error updating detalleHistorial:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new Error('Error al actualizar el detalle con el id: ' + id + ': ' + getErrorMessage(error));
    }
  }

  async remove(id: string, empresaId: string | null) {
    try {
      const detalleHistorial = await this.findScoped(id, empresaId);
      return await this.detalleHistorialRepository.remove(detalleHistorial);
    } catch (error) {
      console.error('Error removing detalleHistorial:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new Error('Error al eliminar el detalle con el id: ' + id + ': ' + getErrorMessage(error));
    }
  }

  async findByHistorialId(historialId: string, empresaId: string | null) {
    try {
      await this.findHistorial(historialId, empresaId);
      return await this.scopedQuery(empresaId)
        .andWhere('historial.id_historial = :historialId', { historialId })
        .getMany();
    } catch (error) {
      console.error('Error finding detalles by historialId:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new Error('Error al encontrar los detalles del historial con el id: ' + historialId + ': ' + getErrorMessage(error));
    }
  }

  private scopedQuery(empresaId: string | null) {
    return this.detalleHistorialRepository
      .createQueryBuilder('detalle')
      .innerJoinAndSelect('detalle.id_historial', 'historial')
      .leftJoinAndSelect('detalle.id_servicio', 'servicio')
      .leftJoinAndSelect('detalle.id_veterinario', 'veterinario')
      .where('historial.id_empresa = :empresaId', { empresaId });
  }

  private async findScoped(id: string, empresaId: string | null): Promise<DetalleHistorial> {
    const detalle = await this.scopedQuery(empresaId)
      .andWhere('detalle.id_detalle_historial = :id', { id })
      .getOne();
    if (!detalle) {
      throw new NotFoundException('DetalleHistorial not found');
    }
    return detalle;
  }

  private relationId(value: unknown, key: string): string {
    if (typeof value === 'string') return value;
    const id = (value as Record<string, unknown> | null | undefined)?.[key];
    return typeof id === 'string' ? id : '';
  }

  private async findHistorial(id_historial: string, empresaId: string | null): Promise<HistorialesMedico> {
    const historial = await this.historialRepository.findOne({
      where: { id_historial: Equal(id_historial), id_empresa: Equal(empresaId) },
    });
    if (!historial) {
      throw new NotFoundException('Historial no encontrado');
    }
    return historial;
  }

  private async findServicio(id_servicio: string, empresaId: string | null): Promise<Servicio> {
    const servicio = await this.servicioRepository.findOne({
      where: { id_servicio: Equal(id_servicio), id_empresa: Equal(empresaId) },
    });
    if (!servicio) {
      throw new NotFoundException('Servicio no encontrado');
    }
    return servicio;
  }

  private async findVeterinario(id_usuario: string, empresaId: string | null): Promise<Usuario> {
    const veterinario = await this.usuarioRepository.findOne({
      where: { id_usuario: Equal(id_usuario), id_empresa: Equal(empresaId) },
    });
    if (!veterinario) {
      throw new NotFoundException('Veterinario no encontrado');
    }
    return veterinario;
  }
}
