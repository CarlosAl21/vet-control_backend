import { getErrorMessage } from 'src/common/error-message';
import { Injectable, NotFoundException } from '@nestjs/common';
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

  async create(createServicioDto: CreateServicioDto) {
    try {
      const { id_empresa, ...rest } = createServicioDto;
      const empresa = await this.findEmpresa(id_empresa);
      const servicio = this.servicioRepository.create({
        ...rest,
        id_empresa: empresa,
      });
      return this.servicioRepository.save(servicio);
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new Error(`Error creando el servicio: ${getErrorMessage(error)}`);
    }
  }

  findAll(empresaId: string) {
    return this.servicioRepository.find({
      where: { id_empresa: Equal(empresaId) },
      relations: ['id_empresa'],
    });
  }

  async findOne(id: string) {
    try {
      const servicio = await this.servicioRepository.findOne({
        where: { id_servicio: id },
        relations: ['id_empresa'],
      });
      if (!servicio) {
        throw new Error(`Servicio con id ${id} no encontrado`);
      }
      return servicio;
    } catch (error) {
      throw new Error(`Error al encontrar un servicio con el id ${id}: ${getErrorMessage(error)}`);
    }
  }

  async update(id: string, updateServicioDto: UpdateServicioDto) {
    try {
      const servicio = await this.servicioRepository.findOne({
        where: { id_servicio: id },
        relations: ['id_empresa'],
      });
      if (!servicio) {
        throw new Error(`Servicio con id ${id} no encontrado`);
      }
      const { id_empresa, ...rest } = updateServicioDto;
      const servicioUpdated = this.servicioRepository.merge(servicio, rest);
      if (id_empresa) {
        servicioUpdated.id_empresa = await this.findEmpresa(id_empresa);
      }
      return this.servicioRepository.save(servicioUpdated);
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new Error(`Error actualizando el servicio con id ${id}: ${getErrorMessage(error)}`);
    }
  }

  async remove(id: string) {
    try {
      const servicio = await this.servicioRepository.findOne({
        where: { id_servicio: id },
      });
      if (!servicio) {
        throw new Error(`Servicio con id ${id} no encontrado`);
      }
      return this.servicioRepository.remove(servicio);
    } catch (error) {
      throw new Error(`Error eliminando el servicio con id ${id}: ${getErrorMessage(error)}`);
    }
  }

  async findByEmpresa(empresaId: string) {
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
