import { getErrorMessage } from 'src/common/error-message';
import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Requester, userAccess } from 'src/auth/user-access';
import { CreateRecordatorioDto } from './dto/create-recordatorio.dto';
import { UpdateRecordatorioDto } from './dto/update-recordatorio.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Recordatorio } from './entities/recordatorio.entity';
import { Mascota } from 'src/mascotas/entities/mascota.entity';
import { Repository } from 'typeorm';

@Injectable()
export class RecordatoriosService {
  constructor(
    @InjectRepository(Recordatorio)
    private readonly recordatorioRepository: Repository<Recordatorio>,
    @InjectRepository(Mascota)
    private readonly mascotaRepository: Repository<Mascota>,
  ) {}

  async create(createRecordatorioDto: CreateRecordatorioDto, empresaId: string | null) {
    if (!empresaId) {
      throw new ForbiddenException('El usuario no pertenece a ninguna empresa');
    }
    try {
      const { id_mascota, ...rest } = createRecordatorioDto;
      const mascota = await this.findMascota(id_mascota, empresaId);
      const recordatorio = this.recordatorioRepository.create({
        ...rest,
        id_mascota: mascota,
      });
      return await this.recordatorioRepository.save(recordatorio);
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new Error(`Error al crear el recordatorio: ${getErrorMessage(error)}`);
    }
  }

  findAll(empresaId: string | null) {
    return this.scopedQuery(empresaId).getMany();
  }

  async findOne(id: string, empresaId: string | null) {
    try {
      return await this.findScoped(id, empresaId);
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new Error(`Error al encontrar el recordatorio: ${getErrorMessage(error)}`);
    }
  }

  async update(id: string, updateRecordatorioDto: UpdateRecordatorioDto, empresaId: string | null) {
    try {
      const recordatorio = await this.findScoped(id, empresaId);
      const { id_mascota, ...rest } = updateRecordatorioDto;
      const recordatorioUpdate = this.recordatorioRepository.merge(recordatorio, rest);
      if (id_mascota) {
        recordatorioUpdate.id_mascota = await this.findMascota(id_mascota, empresaId as string);
      }
      return await this.recordatorioRepository.save(recordatorioUpdate);
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new Error(`Error al actualizar el recordatorio: ${getErrorMessage(error)}`);
    }
  }

  async remove(id: string, empresaId: string | null) {
    try {
      const recordatorio = await this.findScoped(id, empresaId);
      await this.recordatorioRepository.remove(recordatorio);
      return { message: 'Recordatorio eliminado correctamente' };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new Error(`Error al eliminar el recordatorio: ${getErrorMessage(error)}`);
    }
  }

  async findByMascotaId(id_mascota: string, requester: Requester) {
    try {
      const mascota = await this.mascotaRepository.findOne({
        where: { id_mascota },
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
      const query = this.recordatorioRepository
        .createQueryBuilder('recordatorio')
        .leftJoinAndSelect('recordatorio.id_mascota', 'mascota')
        .where('mascota.id_mascota = :id_mascota', { id_mascota });
      if (access === 'staff') {
        query
          .innerJoin('mascota.id_usuario', 'usuario')
          .innerJoin('usuario.clientes', 'cliente', 'cliente.id_empresa = :empresaId', {
            empresaId: requester.empresaId,
          });
      }
      const recordatorios = await query.getMany();
      if (!recordatorios || recordatorios.length === 0) {
        throw new NotFoundException('No se encontraron recordatorios para esta mascota');
      }
      return recordatorios;
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new Error(`Error al buscar recordatorios por mascota: ${getErrorMessage(error)}`);
    }
  }

  private scopedQuery(empresaId: string | null) {
    return this.recordatorioRepository
      .createQueryBuilder('recordatorio')
      .leftJoinAndSelect('recordatorio.id_mascota', 'mascota')
      .innerJoin('mascota.id_usuario', 'usuario')
      .innerJoin('usuario.clientes', 'cliente', 'cliente.id_empresa = :empresaId', { empresaId });
  }

  private async findScoped(id: string, empresaId: string | null) {
    const recordatorio = await this.scopedQuery(empresaId)
      .where('recordatorio.id_recordatorio = :id', { id })
      .getOne();
    if (!recordatorio) {
      throw new NotFoundException('Recordatorio no encontrado');
    }
    return recordatorio;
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
