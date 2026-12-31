import { getErrorMessage } from 'src/common/error-message';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateServicioDto } from './dto/create-servicio.dto';
import { UpdateServicioDto } from './dto/update-servicio.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Equal, Repository } from 'typeorm';
import { Servicio } from './entities/servicio.entity';
import { Empresa } from 'src/empresas/entities/empresa.entity';

@Injectable()
export class ServiciosService {
  constructor(
    @InjectRepository(Servicio)
    private readonly servicioRepository: Repository<Servicio>,
    @InjectRepository(Empresa)
    private readonly empresaRepository: Repository<Empresa>,
  ){}

  async create(createServicioDto: CreateServicioDto, empresaId: string | null) {
    try {
      if (!empresaId) {
        throw new ForbiddenException('El usuario no pertenece a ninguna empresa');
      }
      // The tenant always comes from the JWT; any body id_empresa is discarded.
      const { id_empresa, ...rest } = createServicioDto as CreateServicioDto & { id_empresa?: unknown };
      const empresa = await this.findEmpresa(empresaId);
      const servicio = this.servicioRepository.create({
        ...rest,
        id_empresa: empresa,
      });
      return this.servicioRepository.save(servicio);
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof ForbiddenException) throw error;
      throw new Error(`Error creando el servicio: ${getErrorMessage(error)}`);
    }
  }

  findAll(empresaId: string | null) {
    return this.servicioRepository.find({
      where: { id_empresa: Equal(empresaId) },
      relations: ['id_empresa'],
    });
  }

  async findOne(id: string, empresaId: string | null) {
    try {
      // Equal() keeps the tenant filter even when empresaId is null (no rows -> 404).
      const servicio = await this.servicioRepository.findOne({
        where: { id_servicio: id, id_empresa: Equal(empresaId) },
        relations: ['id_empresa'],
      });
      if (!servicio) {
        throw new NotFoundException('Servicio no encontrado');
      }
      return servicio;
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new Error(`Error al encontrar un servicio con el id ${id}: ${getErrorMessage(error)}`);
    }
  }

  async update(id: string, updateServicioDto: UpdateServicioDto, empresaId: string | null) {
    try {
      const servicio = await this.servicioRepository.findOne({
        where: { id_servicio: id, id_empresa: Equal(empresaId) },
        relations: ['id_empresa'],
      });
      if (!servicio) {
        throw new NotFoundException('Servicio no encontrado');
      }
      // The tenant always comes from the JWT; any body id_empresa is discarded.
      const { id_empresa, ...rest } = updateServicioDto as UpdateServicioDto & { id_empresa?: unknown };
      const servicioUpdated = this.servicioRepository.merge(servicio, rest);
      return this.servicioRepository.save(servicioUpdated);
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new Error(`Error actualizando el servicio con id ${id}: ${getErrorMessage(error)}`);
    }
  }

  async remove(id: string, empresaId: string | null) {
    try {
      const servicio = await this.servicioRepository.findOne({
        where: { id_servicio: id, id_empresa: Equal(empresaId) },
      });
      if (!servicio) {
        throw new NotFoundException('Servicio no encontrado');
      }
      return this.servicioRepository.remove(servicio);
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new Error(`Error eliminando el servicio con id ${id}: ${getErrorMessage(error)}`);
    }
  }

  async findByEmpresa(id_empresa: string, empresaId: string | null) {
    // The route keeps its URL param for the web front, but only the caller's clinic is served.
    if (!empresaId || id_empresa !== empresaId) {
      throw new NotFoundException('Empresa no encontrada');
    }
    try {
      return this.servicioRepository
        .createQueryBuilder('servicio')
        .leftJoinAndSelect('servicio.id_empresa', 'empresa')
        .where('empresa.id_empresa = :empresaId', { empresaId })
        .getMany();
    } catch (error) {
      throw new Error(`Error al encontrar servicios de la empresa con id ${empresaId}: ${getErrorMessage(error)}`);
    }
  }


  private async findEmpresa(id_empresa: string): Promise<Empresa> {
    const empresa = await this.empresaRepository.findOne({
      where: { id_empresa },
    });
    if (!empresa) {
      throw new NotFoundException('Empresa no encontrada');
    }
    return empresa;
  }
}
